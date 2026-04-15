const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();

  console.log("Deploying contracts with account:", deployer.address);

  const Marketplace = await hre.ethers.getContractFactory("Marketplace");
  const marketplace = await Marketplace.deploy(deployer.address);

  await marketplace.deployed();

  console.log("Marketplace deployed to:", marketplace.address);
  console.log("Set this address in frontend/app.js and use a local node or test network.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
