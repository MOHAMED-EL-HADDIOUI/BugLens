# Vulnerable Python fixtures

api_key = "sk_live_51HxAb2K9f3_1234567890abcdef"
password = "supersecret123"

# SQL injection via f-string
def get_user(user_id):
    query = f"SELECT * FROM users WHERE id = {user_id}"
    cursor.execute(query)

def get_user2(name):
    q = "SELECT * FROM users WHERE name = '%s'" % name
    cursor.execute(q)
    r = cursor.execute("SELECT * FROM t WHERE id = %s", (user_id,))  # safe param, should NOT flag

# command injection
import os, subprocess
def run(cmd):
    os.system("ls " + cmd)
    subprocess.run(f"echo {cmd}", shell=True)
    subprocess.Popen(cmd, shell=True)  # variable

# eval
def risky(code):
    eval(code)
    exec(code)

# path traversal
def read_file(user_input):
    import pathlib
    open(os.path.join("uploads", user_input), "r")

# bare except
try:
    do_something()
except:
    pass

try:
    do_something()
except Exception:
    pass

# infinite loop
while True:
    print("loop")

def large_function(a,b,c,d,e,f):
    # exceeds param count + filler for size
    x=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    x+=1
    return x
