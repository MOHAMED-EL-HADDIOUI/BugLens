import { Request } from "express";
import { db } from "./db.js";

export async function getUser(req, res) {
  const userId = req.query.id;
  const user = await findUser(userId);
  res.json(user);
}

async function findUser(userId) {
  return UserRepository.findById(userId);
}

class UserRepository {
  static async findById(userId) {
    const query = `SELECT * FROM users WHERE id = ${userId}`;
    return db.query(query);
  }
}
