<?php
$api_key = "sk_live_51HxAb2K9f31234567890abcdef";
$password = "supersecret123";

function getUser($id) {
    $query = "SELECT * FROM users WHERE id = " . $id;
    mysqli_query($conn, $query);
    $q = sprintf("SELECT * FROM users WHERE name = '%s'", $id);
    mysqli_query($conn, $q);
}

function run($cmd) {
    exec("ls " . $cmd);
    shell_exec($cmd);
}
?>
