# NFT & Virtual Goods Marketplace

This repository contains a marketplace prototype for NFTs and virtual goods with:
- Ethereum (`ETH`) and ERC20 token payment support
- Marketplace fee extraction of `0.1%` per transaction
- Category management with dynamic user-created categories
- Upload/download support for goods metadata
- Safe purchase flow and escrow-style state management
- Frontend login stubs for Google, Microsoft, Firefox, and local accounts

## Files
- `contracts/Marketplace.sol` — Solidity marketplace smart contract
- `scripts/deploy.js` — Deployment script for Hardhat
- `frontend/index.html` — Marketplace UI
- `frontend/app.js` — Frontend interaction code and login flows
- `frontend/style.css` — UI styling

## Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start a local Ethereum node (Hardhat or Ganache):
   ```bash
   npx hardhat node
   ```
3. Deploy the contract:
   ```bash
   npm run deploy
   ```
4. Serve the frontend:
   ```bash
   npm run start
   ```

## Notes
- Replace placeholder OAuth client IDs in `frontend/index.html` for Google and Microsoft login to work.
- For IPFS or file hosting, use `uri` values when listing items. Local demo upload/download uses browser storage.
- `frontend/app.js` includes a local login mode and placeholder external provider buttons.
