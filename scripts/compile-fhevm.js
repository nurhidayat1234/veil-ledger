// Compile ConfidentialPayroll.sol against the installed @fhevm/solidity package.
// Usage: npm install && npm run compile:fhevm
const fs = require("fs");
const path = require("path");
const solc = require("solc");

const root = path.join(__dirname, "..");
const entry = "contracts/fhevm/ConfidentialPayroll.sol";

function findImports(importPath) {
  const candidates = [
    path.join(root, importPath),
    path.join(root, "node_modules", importPath),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return { contents: fs.readFileSync(p, "utf8") };
  }
  return { error: "File not found: " + importPath };
}

const input = {
  language: "Solidity",
  sources: { [entry]: { content: fs.readFileSync(path.join(root, entry), "utf8") } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
let failed = false;
for (const e of output.errors || []) {
  console.log(e.formattedMessage.trim());
  if (e.severity === "error") failed = true;
}
if (failed) process.exit(1);

const c = output.contracts[entry].ConfidentialPayroll;
const fns = c.abi.filter((x) => x.type === "function").map((x) => x.name);
console.log("solc version:", solc.version());
console.log("@fhevm/solidity version:", require("@fhevm/solidity/package.json").version);
console.log("ConfidentialPayroll compiled OK");
console.log("functions:", fns.join(", "));
console.log("bytecode bytes:", c.evm.bytecode.object.length / 2);

fs.mkdirSync(path.join(root, "artifacts"), { recursive: true });
fs.writeFileSync(
  path.join(root, "artifacts/ConfidentialPayroll.json"),
  JSON.stringify({ abi: c.abi, bytecode: "0x" + c.evm.bytecode.object }, null, 2)
);
console.log("artifact: artifacts/ConfidentialPayroll.json");
