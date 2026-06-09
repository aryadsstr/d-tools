const socket = io();

const auctionCard = document.querySelector(".auction-card");
const winnerCard = document.getElementById("winnerCard");

const itemName = document.getElementById("itemName");
const topBidder = document.getElementById("topBidder");
const highestBid = document.getElementById("highestBid");
const timer = document.getElementById("timer");

const leaderboard = document.getElementById("leaderboard");
const history = document.getElementById("history");

const winnerItem = document.getElementById("winnerItem");
const winnerName = document.getElementById("winnerName");
const winnerBid = document.getElementById("winnerBid");

const giftAlerts = document.getElementById("giftAlerts");
const winnerAvatar = document.getElementById("winnerAvatar");

let endTime = null;

socket.on("connect", () => {
    console.log("Overlay connected:", socket.id);
});

socket.on("auction:update", (data) => {
    const auction = data.auction;

    auctionCard.style.display = "block";
    winnerCard.style.display = "none";

    itemName.innerText = auction.itemName || "-";
    topBidder.innerText = auction.highestBidder || "-";
    highestBid.innerText = `${auction.highestBid || 0} 💎`;
    endTime = auction.endTime;

    renderLeaderboard(data.bidders || {});
    renderHistory(data.lastBid);

    if (data.lastBid) {

        showGiftAlert(data.lastBid);

        if (data.lastBid.amount > 100) {
            triggerShake();
        }

    }
});

socket.on("auction:winner", (data) => {
    auctionCard.style.display = "none";
    winnerCard.style.display = "block";

    showWinnerConfetti();
    winnerItem.innerText = data.itemName || "-";
    winnerName.innerText = data.winner || "-";
    winnerBid.innerText = `${data.bid || 0} 💎`;

    if (data.avatar) {
        winnerAvatar.src = data.avatar;
        winnerAvatar.style.display = "block";
    } else {
        winnerAvatar.removeAttribute("src");
        winnerAvatar.style.display = "none";
    }

    endTime = null;
});

function renderLeaderboard(bidders) {
    leaderboard.innerHTML = "";

    const topBidders = Object.values(bidders)
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);

    if (topBidders.length === 0) {
        leaderboard.innerHTML = `<div class="empty">Belum ada bidder</div>`;
        return;
    }

    topBidders.forEach((bidder, index) => {
        const div = document.createElement("div");
        div.className = "leaderboard-row";

        div.innerHTML = `
            <div class="rank">#${index + 1}</div>
            <div class="bidder-name">${bidder.nickname}</div>
            <div class="bidder-point">${bidder.total} 💎</div>
        `;

        leaderboard.appendChild(div);
    });
}

function renderHistory(lastBid) {
    if (!lastBid) {
        return;
    }

    const div = document.createElement("div");
    div.className = "history-row";

    div.innerHTML = `
        <div class="rank">⚡</div>
        <div class="history-name">${lastBid.nickname} - ${lastBid.giftName}</div>
        <div class="history-point">+${lastBid.amount} 💎</div>
    `;

    history.prepend(div);

    while (history.children.length > 5) {
        history.removeChild(history.lastChild);
    }
}

function showGiftAlert(lastBid) {

    const alert = document.createElement("div");

    alert.className = "gift-alert";

    alert.innerHTML = `
        <div class="gift-name">
            🎁 ${lastBid.giftName}
        </div>

        <div class="gift-user">
            ${lastBid.nickname}
        </div>

        <div class="gift-amount">
            +${lastBid.amount} 💎
        </div>
    `;

    giftAlerts.prepend(alert);

    setTimeout(() => {
        alert.classList.add("hide");

        setTimeout(() => {
            alert.remove();
        }, 400);

    }, 3000);
}

function triggerShake() {

    auctionCard.classList.add("shake");

    setTimeout(() => {
        auctionCard.classList.remove("shake");
    }, 500);

}

function showWinnerConfetti() {

    confetti({
        particleCount: 250,
        spread: 180,
        origin: {
            y: 0.5
        }
    });

}

setInterval(() => {

    if (!endTime) {
        timer.innerText = "00:00";
        return;
    }

    const remaining = Math.max(0, endTime - Date.now());
    const seconds = Math.floor(remaining / 1000);

    if (seconds <= 10) {
        timer.classList.add("timer-critical");
    } else {
        timer.classList.remove("timer-critical");
    }

    const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
    const ss = String(seconds % 60).padStart(2, "0");

    timer.innerText = `${mm}:${ss}`;

}, 300);