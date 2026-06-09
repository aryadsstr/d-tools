const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { WebcastPushConnection } = require("tiktok-live-connector");

require("dotenv").config();
const cookieParser = require("cookie-parser");
const crypto = require("crypto");
const app = express();
const server = http.createServer(app);
const io = new Server(server);

const fs = require("fs");
const path = require("path");

app.use(express.json());
app.use(express.static("public"));

let auction = {
    active: false,
    itemName: "-",
    highestBid: 0,
    highestBidder: "-",
    highestBidAvatar: null,
    endTime: null
};

let bidders = {};
let timerInterval = null;

const DATA_DIR = path.join(__dirname, "data");
const WINNERS_FILE = path.join(DATA_DIR, "winners.json");

if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
}

if (!fs.existsSync(WINNERS_FILE)) {
    fs.writeFileSync(WINNERS_FILE, JSON.stringify([], null, 2));
}

function emitAuctionUpdate(lastBid = null) {
    io.emit("auction:update", {
        auction,
        bidders,
        lastBid
    });
}

function startTimerCheck() {
    if (timerInterval) {
        clearInterval(timerInterval);
    }

    timerInterval = setInterval(() => {
        if (!auction.active || !auction.endTime) {
            return;
        }

        if (Date.now() >= auction.endTime) {
            auction.active = false;

            const winnerData = {
                winner: auction.highestBidder,
                bid: auction.highestBid,
                itemName: auction.itemName,
                avatar: auction.highestBidAvatar
            };

            saveWinner(winnerData);

            io.emit("auction:winner", winnerData);

            clearInterval(timerInterval);
            timerInterval = null;
        }
    }, 500);
}

function handleGift(data) {
    if (!auction.active) {
        return;
    }

    const username = data.uniqueId || "unknown";
    const nickname = data.nickname || username;
    const giftName = data.giftName || "Unknown Gift";

    const diamondCount = Number(data.diamondCount || 0);
    const repeatCount = Number(data.repeatCount || 1);

    const amount = diamondCount * repeatCount;

    if (amount <= 0) {
        return;
    }

    bidders[username] = {
        username,
        nickname,
        profilePictureUrl: data.profilePictureUrl || null,
        total: (bidders[username]?.total || 0) + amount
    };

    const topBidder = Object.values(bidders)
        .sort((a, b) => b.total - a.total)[0];

    auction.highestBidder = topBidder.nickname;
    auction.highestBid = topBidder.total;
    auction.highestBidAvatar = topBidder.profilePictureUrl;

    const remainingTime = auction.endTime - Date.now();

    if (remainingTime <= 10_000) {
        auction.endTime += 30_000;
    }

    emitAuctionUpdate({
        username,
        nickname,
        giftName,
        diamondCount,
        repeatCount,
        amount
    });
}

function saveWinner(winnerData) {
    const winners = JSON.parse(fs.readFileSync(WINNERS_FILE, "utf8"));

    winners.unshift({
        ...winnerData,
        createdAt: new Date().toISOString()
    });

    fs.writeFileSync(WINNERS_FILE, JSON.stringify(winners, null, 2));
}

let tiktokLive = null;
let tiktokStatus = {
    connected: false,
    username: null,
    message: "Not connected"
};

async function connectTikTok(username) {
    if (!username) {
        throw new Error("Username TikTok wajib diisi");
    }

    if (tiktokLive) {
        try {
            await tiktokLive.disconnect();
        } catch (err) {
            console.log("Disconnect old TikTok error:", err.message);
        }

        tiktokLive = null;
    }

    tiktokLive = new WebcastPushConnection(username);

    tiktokLive.on("gift", (data) => {
        console.log(JSON.stringify(data, null, 2));
        console.log("Gift received:", {
            username: data.uniqueId,
            nickname: data.nickname,
            giftName: data.giftName,
            diamondCount: data.diamondCount,
            repeatCount: data.repeatCount,
            giftType: data.giftType,
            repeatEnd: data.repeatEnd
        });

        if (data.giftType === 1 && !data.repeatEnd) {
            return;
        }

        handleGift(data);
    });

    await tiktokLive.connect();
    const state = tiktokLive.getState?.();

    console.log("TikTok state:", state);

    tiktokStatus = {
        connected: true,
        username,
        message: `Connected to @${username} - waiting for live events`
    };

    io.emit("tiktok:status", tiktokStatus);

    return tiktokStatus;
}

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "Server Running"
    });
});

app.post("/auction/start", (req, res) => {
    const itemName = req.body.itemName || "Item Lelang";
    const duration = Number(req.body.duration || 60);

    bidders = {};

    auction = {
        active: true,
        itemName,
        highestBid: 0,
        highestBidder: "-",
        highestBidAvatar: null,
        endTime: Date.now() + duration * 1000
    };

    emitAuctionUpdate();
    startTimerCheck();

    res.json({
        success: true,
        auction
    });
});

app.post("/auction/stop", (req, res) => {
    auction.active = false;

    const winnerData = {
        winner: auction.highestBidder,
        bid: auction.highestBid,
        itemName: auction.itemName,
        avatar: auction.highestBidAvatar
    };

    saveWinner(winnerData);

    io.emit("auction:winner", winnerData);

    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }

    res.json({
        success: true
    });
});

app.post("/auction/reset", (req, res) => {
    bidders = {};

    auction = {
        active: false,
        itemName: "-",
        highestBid: 0,
        highestBidder: "-",
        highestBidAvatar: null,
        endTime: null
    };

    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }

    emitAuctionUpdate();

    res.json({
        success: true
    });
});

app.post("/test-gift", (req, res) => {
    const data = {
        uniqueId: req.body.username || "tester",
        nickname: req.body.nickname || "Tester",
        giftName: req.body.giftName || "Rose",
        diamondCount: Number(req.body.diamondCount || 1),
        repeatCount: Number(req.body.repeatCount || 1)
    };

    handleGift(data);

    res.json({
        success: true,
        data
    });
});

io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);
    socket.emit("tiktok:status", tiktokStatus);

    socket.emit("auction:update", {
        auction,
        bidders,
        lastBid: null
    });

    socket.on("disconnect", () => {
        console.log("Client disconnected:", socket.id);
    });
});

app.get("/auction/winners", (req, res) => {
    const winners = JSON.parse(fs.readFileSync(WINNERS_FILE, "utf8"));

    res.json({
        success: true,
        winners
    });
});

app.post("/tiktok/connect", async (req, res) => {
    try {
        const username = String(req.body.username || "")
            .replace("@", "")
            .trim();

        const status = await connectTikTok(username);

        res.json({
            success: true,
            status
        });
    } catch (err) {
        tiktokStatus = {
            connected: false,
            username: req.body.username || null,
            message: err.message
        };

        io.emit("tiktok:status", tiktokStatus);

        res.status(400).json({
            success: false,
            message: err.message
        });
    }
});

app.get("/tiktok/status", (req, res) => {
    res.json({
        success: true,
        status: tiktokStatus
    });
});

app.use(cookieParser());

app.get("/auth/tiktok", (req, res) => {
    const csrfState = crypto.randomBytes(16).toString("hex");

    res.cookie("csrfState", csrfState, {
        maxAge: 60 * 1000,
        httpOnly: true,
        sameSite: "lax",
        secure: true
    });

    const params = new URLSearchParams({
        client_key: process.env.TIKTOK_CLIENT_KEY,
        response_type: "code",
        scope: "user.info.basic",
        redirect_uri: process.env.TIKTOK_REDIRECT_URI,
        state: csrfState
    });

    res.redirect(`https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`);
});

app.get("/auth/tiktok/callback", async (req, res) => {
    const { code, state, error, error_description } = req.query;

    if (error) {
        return res.send(`TikTok login gagal: ${error_description || error}`);
    }

    if (!state || state !== req.cookies.csrfState) {
        return res.status(403).send("Invalid state");
    }

    const body = new URLSearchParams({
        client_key: process.env.TIKTOK_CLIENT_KEY,
        client_secret: process.env.TIKTOK_CLIENT_SECRET,
        code,
        grant_type: "authorization_code",
        redirect_uri: process.env.TIKTOK_REDIRECT_URI
    });

    const tokenRes = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "Cache-Control": "no-cache"
        },
        body
    });

    const tokenJson = await tokenRes.json();

    if (!tokenRes.ok) {
        return res.status(400).json(tokenJson);
    }

    res.cookie("tiktokAccessToken", tokenJson.access_token, {
        httpOnly: true,
        sameSite: "lax",
        secure: true
    });

    res.redirect("/admin.html");
});

server.listen(3000, () => {
    console.log("Server running");
    console.log("Overlay: http://localhost:3000");
    console.log("Admin:   http://localhost:3000/admin.html");
});