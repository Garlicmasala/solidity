const CONTRACT_ADDRESS = "0xREPLACE_WITH_DEPLOYED_ADDRESS";
const LOCAL_FILE_STORAGE_KEY = "marketplace-file-cache";
const marketplaceAbi = [
  "function nextItemId() view returns (uint256)",
  "function items(uint256) view returns (uint256,address,uint256,address,string,string,bool,address,uint256,bool)",
  "function listItem(uint256,address,string,bool,address,uint256,string) returns (uint256)",
  "function purchaseItem(uint256) payable",
  "function getUserPurchases(address) view returns (uint256[])",
  "function getPurchasedItemUri(uint256) view returns (string)",
  "function addCategory(string)"
];

let provider;
let signer;
let contract;
let account;
let userMode = "anonymous";

function setStatus(text) {
  document.getElementById("userMode").textContent = text;
}

function setAccount(address) {
  document.getElementById("accountAddress").textContent = address || "not connected";
}

function setContractAddress(address) {
  document.getElementById("contractAddress").textContent = address;
}

async function connectWallet() {
  if (!window.ethereum) {
    alert("MetaMask or another Ethereum wallet is required.");
    return;
  }

  provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  signer = await provider.getSigner();
  account = await signer.getAddress();
  contract = new ethers.Contract(CONTRACT_ADDRESS, marketplaceAbi, signer);

  setAccount(account);
  setContractAddress(CONTRACT_ADDRESS);
  setStatus(userMode);
  refreshItems();
}

function googleLogin() {
  userMode = "Google";
  setStatus(userMode);
  alert("Google login placeholder: replace with Google Identity Services configuration and client id.");
}

function microsoftLogin() {
  userMode = "Microsoft";
  setStatus(userMode);
  alert("Microsoft login placeholder: replace with MSAL or OAuth configuration and client id.");
}

function firefoxLogin() {
  userMode = "Firefox";
  setStatus(userMode);
  alert("Firefox login placeholder: implement browser-based or Firefox Accounts authentication.");
}

async function handleLocalLogin(event) {
  event.preventDefault();
  const username = document.getElementById("localUsername").value.trim();
  const password = document.getElementById("localPassword").value;
  if (!username || !password) return false;

  const users = JSON.parse(localStorage.getItem("marketplace-users") || "{}");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
  const hash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");

  if (users[username] && users[username] !== hash) {
    alert("Invalid password for this local account.");
    return false;
  }

  users[username] = hash;
  localStorage.setItem("marketplace-users", JSON.stringify(users));
  userMode = `Local:${username}`;
  setStatus(userMode);
  alert(`Signed in as ${username}.`);
  return false;
}

async function listItem(event) {
  event.preventDefault();
  if (!contract) {
    alert("Connect wallet before listing.");
    return false;
  }

  const uri = document.getElementById("itemUri").value.trim();
  const price = document.getElementById("itemPrice").value.trim();
  const category = document.getElementById("itemCategory").value.trim() || "Miscellaneous";
  const isNft = document.getElementById("itemIsNft").checked;
  const nftContract = document.getElementById("itemNftContract").value.trim() || ethers.ZeroAddress;
  const tokenId = document.getElementById("itemTokenId").value.trim() || 0;
  const paymentToken = document.getElementById("itemPaymentToken").value.trim() || ethers.ZeroAddress;

  try {
    const priceWei = ethers.parseEther(price);
    const tx = await contract.listItem(priceWei, paymentToken, category, isNft, nftContract, tokenId, uri);
    await tx.wait();
    alert("Item listed successfully.");
    refreshItems();
  } catch (error) {
    console.error(error);
    alert("Failed to list item. Check console for details.");
  }
  return false;
}

async function refreshItems() {
  if (!contract) {
    document.getElementById("itemsList").innerHTML = "<p>Connect wallet to view listings.</p>";
    return;
  }

  const itemCount = Number(await contract.nextItemId());
  const items = [];
  for (let i = 0; i < itemCount; i += 1) {
    const item = await contract.items(i);
    if (!item[9]) continue; // only show active items
    items.push({
      id: item[0],
      seller: item[1],
      price: item[2],
      paymentToken: item[3],
      uri: item[4],
      category: item[5],
      isNft: item[6],
      nftContract: item[7],
      tokenId: item[8],
      active: item[9]
    });
  }

  const list = document.getElementById("itemsList");
  list.innerHTML = items.length === 0
    ? "<p>No active listings yet.</p>"
    : items.map(renderItemCard).join("");
}

function renderItemCard(item) {
  const payment = item.paymentToken === ethers.ZeroAddress ? "ETH" : item.paymentToken;
  return `
    <div class="listing">
      <p><strong>ID:</strong> ${item.id}</p>
      <p><strong>Price:</strong> ${ethers.formatEther(item.price)} ${payment}</p>
      <p><strong>Category:</strong> ${item.category}</p>
      <p><strong>Type:</strong> ${item.isNft ? `NFT (${item.nftContract} #${item.tokenId})` : "Virtual good"}</p>
      <p><strong>URI:</strong> ${item.uri}</p>
      <p><strong>Seller:</strong> ${item.seller}</p>
      <button onclick="purchaseItem(${item.id}, '${item.paymentToken}')">Purchase</button>
    </div>
  `;
}

async function purchaseItem(itemId, paymentToken) {
  if (!contract) {
    alert("Connect wallet before purchasing.");
    return;
  }

  try {
    if (paymentToken === ethers.ZeroAddress) {
      const item = await contract.items(itemId);
      const price = item[2];
      const tx = await contract.purchaseItem(itemId, { value: price });
      await tx.wait();
    } else {
      const token = new ethers.Contract(paymentToken, ["function approve(address,uint256) returns (bool)", "function allowance(address,address) view returns (uint256)"], signer);
      const item = await contract.items(itemId);
      const price = item[2];
      const allowance = await token.allowance(account, CONTRACT_ADDRESS);
      if (allowance < price) {
        const approveTx = await token.approve(CONTRACT_ADDRESS, price);
        await approveTx.wait();
      }
      const tx = await contract.purchaseItem(itemId);
      await tx.wait();
    }

    alert("Purchase complete.");
    refreshDownloads();
    refreshItems();
  } catch (error) {
    console.error(error);
    alert("Purchase failed.");
  }
}

async function refreshDownloads() {
  if (!contract || !account) {
    document.getElementById("downloadsList").innerHTML = "<p>Connect wallet to see downloads.</p>";
    return;
  }

  const ids = await contract.getUserPurchases(account);
  const list = document.getElementById("downloadsList");
  if (!ids || ids.length === 0) {
    list.innerHTML = "<p>You have not purchased any goods yet.</p>";
    return;
  }

  const cards = await Promise.all(ids.map(async (itemId) => {
    const uri = await contract.getPurchasedItemUri(itemId);
    return `
      <div class="listing">
        <p><strong>Item ID:</strong> ${itemId}</p>
        <p><strong>URI:</strong> ${uri}</p>
        <button onclick="downloadPurchasedItem(${itemId})">Download</button>
      </div>
    `;
  }));

  list.innerHTML = cards.join("");
}

async function downloadPurchasedItem(itemId) {
  try {
    const uri = await contract.getPurchasedItemUri(itemId);
    const stored = JSON.parse(localStorage.getItem(LOCAL_FILE_STORAGE_KEY) || "{}");
    const fileRecord = stored[uri];
    if (fileRecord) {
      const blob = base64ToBlob(fileRecord.data, fileRecord.type);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = fileRecord.name || `download-${itemId}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }

    window.open(uri, "_blank");
  } catch (error) {
    console.error(error);
    alert("Could not download item.");
  }
}

function base64ToBlob(base64, mime) {
  const binary = atob(base64);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    array[i] = binary.charCodeAt(i);
  }
  return new Blob([array], { type: mime });
}

async function uploadFile(event) {
  event.preventDefault();
  const fileInput = document.getElementById("uploadFileInput");
  const file = fileInput.files[0];
  if (!file) {
    alert("Select a file to upload.");
    return false;
  }

  const reader = new FileReader();
  reader.onload = function () {
    const base64 = reader.result.split(",")[1];
    const key = `local://${file.name}-${Date.now()}`;
    const stored = JSON.parse(localStorage.getItem(LOCAL_FILE_STORAGE_KEY) || "{}");
    stored[key] = {
      name: file.name,
      type: file.type || "application/octet-stream",
      data: base64
    };
    localStorage.setItem(LOCAL_FILE_STORAGE_KEY, JSON.stringify(stored));
    document.getElementById("itemUri").value = key;
    alert(`Local file stored. Use URI ${key} when listing.`);
  };
  reader.readAsDataURL(file);
  return false;
}

window.addEventListener("load", () => {
  setStatus(userMode);
  setContractAddress(CONTRACT_ADDRESS);
  setAccount("not connected");
});
