#!/usr/bin/env node
// 生成管理员密码哈希（PBKDF2-SHA256, 100000 次迭代，与 Worker 端校验保持一致）
// 用法：node scripts/hash-password.mjs "你的密码"

import { pbkdf2Sync, randomBytes } from 'node:crypto'

const password = process.argv[2]
if (!password) {
  console.error('用法: node scripts/hash-password.mjs "你的密码"')
  process.exit(1)
}

const ITERATIONS = 100000
const salt = randomBytes(16)
const hash = pbkdf2Sync(password, salt, ITERATIONS, 32, 'sha256')
console.log(`pbkdf2$${ITERATIONS}$${salt.toString('base64')}$${hash.toString('base64')}`)