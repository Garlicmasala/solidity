// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721.sol";

contract Marketplace is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    event ItemListed(uint256 indexed itemId, address indexed seller, uint256 price, address paymentToken, string category, bool isNft, address nftContract, uint256 tokenId, string uri);
    event ItemPurchased(uint256 indexed itemId, address indexed buyer, uint256 price, address paymentToken);
    event ItemCancelled(uint256 indexed itemId, address indexed seller);
    event CategoryAdded(string category);
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);
    event FeeUpdated(uint16 oldFeeBps, uint16 newFeeBps);

    struct Item {
        uint256 id;
        address seller;
        uint256 price;
        address paymentToken;
        string uri;
        string category;
        bool isNft;
        address nftContract;
        uint256 tokenId;
        bool active;
    }

    uint256 public nextItemId;
    uint16 public feeBps = 10; // 0.1%
    address public treasury;

    mapping(uint256 => Item) public items;
    mapping(string => bool) public categoryExists;
    string[] public categories;
    mapping(address => mapping(uint256 => bool)) public purchasedItem;
    mapping(address => uint256[]) public purchases;

    constructor(address treasury_) {
        require(treasury_ != address(0), "Marketplace: treasury cannot be zero");
        treasury = treasury_;
        _addCategory("Miscellaneous");
    }

    modifier existingCategory(string calldata category) {
        if (!categoryExists[category]) {
            _addCategory(category);
        }
        _;
    }

    function _addCategory(string memory category) internal {
        require(bytes(category).length > 0, "Marketplace: category required");
        if (!categoryExists[category]) {
            categoryExists[category] = true;
            categories.push(category);
            emit CategoryAdded(category);
        }
    }

    function addCategory(string calldata category) external {
        _addCategory(category);
    }

    function listItem(
        uint256 price,
        address paymentToken,
        string calldata category,
        bool isNft,
        address nftContract,
        uint256 tokenId,
        string calldata uri
    ) external returns (uint256) {
        require(price > 0, "Marketplace: price must be positive");
        require(bytes(uri).length > 0, "Marketplace: uri required");
        if (isNft) {
            require(nftContract != address(0), "Marketplace: nft contract required");
            require(IERC721(nftContract).ownerOf(tokenId) == msg.sender, "Marketplace: not the NFT owner");
        }

        _addCategory(category);

        uint256 itemId = nextItemId++;
        items[itemId] = Item({
            id: itemId,
            seller: msg.sender,
            price: price,
            paymentToken: paymentToken,
            uri: uri,
            category: category,
            isNft: isNft,
            nftContract: nftContract,
            tokenId: tokenId,
            active: true
        });

        emit ItemListed(itemId, msg.sender, price, paymentToken, category, isNft, nftContract, tokenId, uri);
        return itemId;
    }

    function cancelItem(uint256 itemId) external nonReentrant {
        Item storage item = items[itemId];
        require(item.active, "Marketplace: item not active");
        require(item.seller == msg.sender || owner() == msg.sender, "Marketplace: only seller or owner");

        item.active = false;
        emit ItemCancelled(itemId, msg.sender);
    }

    function purchaseItem(uint256 itemId) external payable nonReentrant {
        Item storage item = items[itemId];
        require(item.active, "Marketplace: item not active");
        require(item.seller != address(0), "Marketplace: invalid item");
        require(item.seller != msg.sender, "Marketplace: cannot buy your own item");

        item.active = false;

        uint256 fee = (item.price * feeBps) / 10000;
        uint256 sellerAmount = item.price - fee;

        if (item.paymentToken == address(0)) {
            require(msg.value == item.price, "Marketplace: incorrect ETH amount");
            payable(treasury).transfer(fee);
            payable(item.seller).transfer(sellerAmount);
        } else {
            IERC20 token = IERC20(item.paymentToken);
            token.safeTransferFrom(msg.sender, address(this), item.price);
            token.safeTransfer(item.seller, sellerAmount);
            token.safeTransfer(treasury, fee);
        }

        purchasedItem[msg.sender][itemId] = true;
        purchases[msg.sender].push(itemId);

        if (item.isNft) {
            IERC721(item.nftContract).safeTransferFrom(item.seller, msg.sender, item.tokenId);
        }

        emit ItemPurchased(itemId, msg.sender, item.price, item.paymentToken);
    }

    function updateTreasury(address newTreasury) external onlyOwner {
        require(newTreasury != address(0), "Marketplace: treasury cannot be zero");
        address oldTreasury = treasury;
        treasury = newTreasury;
        emit TreasuryUpdated(oldTreasury, newTreasury);
    }

    function updateFeeBps(uint16 newFeeBps) external onlyOwner {
        require(newFeeBps <= 1000, "Marketplace: fee limit exceeded");
        emit FeeUpdated(feeBps, newFeeBps);
        feeBps = newFeeBps;
    }

    function getCategories() external view returns (string[] memory) {
        return categories;
    }

    function getPurchasedItemUri(uint256 itemId) external view returns (string memory) {
        require(purchasedItem[msg.sender][itemId] || items[itemId].seller == msg.sender, "Marketplace: access denied");
        return items[itemId].uri;
    }

    function getUserPurchases(address account) external view returns (uint256[] memory) {
        return purchases[account];
    }
}
