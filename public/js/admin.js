const socket = io();

const statusItem = document.getElementById("statusItem");
const statusBidder = document.getElementById("statusBidder");
const statusBid = document.getElementById("statusBid");
const statusTimer = document.getElementById("statusTimer");
const statusLeaderboard = document.getElementById("statusLeaderboard");
const connectionBadge = document.getElementById("connectionBadge");

let adminEndTime = null;

socket.on("auction:update", (data) => {
    const auction = data.auction;

    statusItem.innerText = auction.itemName;
    statusBidder.innerText = auction.highestBidder;
    statusBid.innerText = `${auction.highestBid} Points`;
    adminEndTime = auction.endTime;

    statusLeaderboard.innerHTML = "";

    const topBidders = Object.values(data.bidders || {})
        .sort((a, b) => b.total - a.total)
        .slice(0, 10);

    if (topBidders.length === 0) {
        statusLeaderboard.innerHTML = `<div class="empty">Belum ada bidder</div>`;
        return;
    }

    topBidders.forEach((bidder, index) => {
        const div = document.createElement("div");
        div.className = "leaderboard-row";

        div.innerHTML = `
            <div class="rank">#${index + 1}</div>
            <div class="bidder-info">
                <strong>${bidder.nickname}</strong>
                <span>@${bidder.username}</span>
            </div>
            <div class="bidder-point">${bidder.total} 💎</div>
        `;

        statusLeaderboard.appendChild(div);
    });
});

socket.on("auction:winner", (data) => {
    statusItem.innerText = data.itemName;
    statusBidder.innerText = `WINNER: ${data.winner}`;
    statusBid.innerText = `${data.bid} Points`;
    adminEndTime = null;
});

setInterval(() => {
    if (!adminEndTime) {
        statusTimer.innerText = "00:00";
        return;
    }

    const remaining = Math.max(0, adminEndTime - Date.now());
    const seconds = Math.floor(remaining / 1000);

    const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
    const ss = String(seconds % 60).padStart(2, "0");

    statusTimer.innerText = `${mm}:${ss}`;
}, 300);

async function startAuction() {
    const itemName = document.getElementById("itemName").value;
    const duration = document.getElementById("duration").value;

    await fetch("/auction/start", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            itemName,
            duration
        })
    });
}

async function resetAuction() {
    await fetch("/auction/reset", {
        method: "POST"
    });
}

async function sendTestGift() {
    const username = document.getElementById("username").value;
    const nickname = document.getElementById("nickname").value;
    const giftName = document.getElementById("giftName").value;
    const diamondCount = document.getElementById("diamondCount").value;
    const repeatCount = document.getElementById("repeatCount").value;

    await fetch("/test-gift", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            username,
            nickname,
            giftName,
            diamondCount,
            repeatCount
        })
    });
}

async function stopAuction() {
    await fetch("/auction/stop", {
        method: "POST"
    });
}

function toggleTestGift() {
    const content = document.getElementById("testGiftContent");
    const toggle = document.getElementById("testGiftToggle");

    content.classList.toggle("hidden");

    toggle.innerText = content.classList.contains("hidden")
        ? "Show"
        : "Hide";
}

async function connectTikTokLive() {
    const username = document.getElementById("tiktokUsername").value.trim();

    if (!username) {
        alert("Username TikTok wajib diisi");
        return;
    }

    connectionBadge.classList.remove("online");
    connectionBadge.classList.add("offline");
    connectionBadge.innerText = "CONNECTING...";

    try {
        const res = await fetch("/tiktok/connect", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ username })
        });

        const json = await res.json();

        if (!json.success) {
            connectionBadge.classList.remove("online");
            connectionBadge.classList.add("offline");
            connectionBadge.innerText = "🔴 OFFLINE";

            alert(json.message || "Gagal connect TikTok");
            return;
        }

        connectionBadge.classList.remove("offline");
        connectionBadge.classList.add("online");
        connectionBadge.innerText = `🟢 ${json.status.username}`;

    } catch (err) {
        connectionBadge.classList.remove("online");
        connectionBadge.classList.add("offline");
        connectionBadge.innerText = "🔴 OFFLINE";

        alert("Error connect TikTok: " + err.message);
    }
}

socket.on("tiktok:status", (status) => {
    if (!connectionBadge) return;

    if (status.connected) {
        connectionBadge.classList.remove("offline");
        connectionBadge.classList.add("online");
        connectionBadge.innerText = `🟢 ${status.username}`;
    } else {
        connectionBadge.classList.remove("online");
        connectionBadge.classList.add("offline");
        connectionBadge.innerText = "🔴 OFFLINE";
    }
});