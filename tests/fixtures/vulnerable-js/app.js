// Vulnerable JS fixtures for BugLens detection tests

const apiKey = "sk_live_51HxAb2K9f3 secret key 1234567890abcdef";
const password = "supersecret123";

const AWS_KEY = "AKIAIOSFODNN7EXAMPLE";

// SQL injection via template literal
function getUser(id) {
  const query = `SELECT * FROM users WHERE id = ${id}`;
  db.query(query);
}

// SQL concat
function getUser2(id) {
  const q = "SELECT * FROM users WHERE id = " + id;
  db.query(q);
}

// XSS
function render(userInput) {
  document.getElementById("out").innerHTML = userInput;
  element.outerHTML = "<div>" + userInput + "</div>";
  return <div dangerouslySetInnerHTML={{ __html: userInput }} />;
}

// command injection
const { exec } = require("child_process");
function run(cmd) {
  exec(`ls ${cmd}`, (err, stdout) => console.log(stdout));
}
function run2(userInput) {
  const { spawn } = require("child_process");
  spawn("sh", ["-c", userInput]);
}

// eval
function risky(code) {
  eval(code);
  const fn = new Function("return " + code)();
}

// insecure random near token
function generateToken() {
  const token = Math.random().toString(36).slice(2);
  return token;
}

// path traversal
const fs = require("fs");
function readFile(userPath) {
  const data = fs.readFileSync("./uploads/" + userPath, "utf8");
  return data;
}

// empty catch
try {
  doSomething();
} catch (e) {}

// unreachable
function foo(x) {
  return x * 2;
  console.log("unreachable");
}

// == loose equality
if (userInput == "admin") {
  console.log("admin");
}

// infinite loop without break
while (true) {
  console.log("loop");
}

// too many params & large function
function bigFunction(a, b, c, d, e, f, g) {
  if (a) {
    if (b) {
      if (c) {
        if (d) {
          if (e) {
            console.log("deep nesting");
          }
        }
      }
    }
  }
  // filler lines to exceed 80
  let x=1; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; x++; 
  return x;
}

// floating promise (high precision: only Async suffix flagged)
async function fetchDataAsync() { return 1; }
function caller() {
  fetchDataAsync();
}
