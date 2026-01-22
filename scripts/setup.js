#!/usr/bin/env node
/**
 * EP Pack Development Setup Script
 *
 * This script handles the complete setup process:
 * 1. Checks prerequisites (Docker, Node)
 * 2. Copies .env if needed
 * 3. Starts database
 * 4. Runs migrations
 * 5. Seeds data
 * 6. Installs Playwright browsers
 * 7. Starts dev server
 */

const { execSync, spawn } = require('child_process')
const fs = require('fs')
const path = require('path')

const ROOT = process.cwd()

// ANSI colors
const RED = '\x1b[31m'
const GREEN = '\x1b[32m'
const YELLOW = '\x1b[33m'
const BLUE = '\x1b[34m'
const RESET = '\x1b[0m'
const BOLD = '\x1b[1m'

function log(msg, color = RESET) {
  console.log(`${color}${msg}${RESET}`)
}

function logStep(step, msg) {
  console.log(`\n${BLUE}[${step}]${RESET} ${BOLD}${msg}${RESET}`)
}

function logSuccess(msg) {
  console.log(`  ${GREEN}✓${RESET} ${msg}`)
}

function logError(msg) {
  console.log(`  ${RED}✗${RESET} ${msg}`)
}

function logWarn(msg) {
  console.log(`  ${YELLOW}!${RESET} ${msg}`)
}

function run(cmd, options = {}) {
  try {
    return execSync(cmd, {
      stdio: options.silent ? 'pipe' : 'inherit',
      encoding: 'utf-8',
      ...options
    })
  } catch (error) {
    if (options.ignoreError) return null
    throw error
  }
}

function checkCommand(cmd, name) {
  try {
    execSync(`${cmd} --version`, { stdio: 'pipe' })
    return true
  } catch {
    return false
  }
}

async function waitForDb(maxAttempts = 30) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      execSync('npx prisma db execute --stdin <<< "SELECT 1"', {
        stdio: 'pipe',
        shell: '/bin/bash'
      })
      return true
    } catch {
      await new Promise(r => setTimeout(r, 1000))
    }
  }
  return false
}

async function main() {
  console.log(`
${BLUE}╔═══════════════════════════════════════════════════════════╗
║              ${BOLD}EP Pack Development Setup${RESET}${BLUE}                      ║
╚═══════════════════════════════════════════════════════════╝${RESET}
`)

  // Step 1: Check prerequisites
  logStep('1/7', 'Checking prerequisites...')

  const hasNode = checkCommand('node', 'Node.js')
  const hasDocker = checkCommand('docker', 'Docker')
  const hasNpm = checkCommand('npm', 'npm')

  if (hasNode) logSuccess('Node.js installed')
  else {
    logError('Node.js not found')
    log('\n  Please install Node.js from https://nodejs.org/', RED)
    process.exit(1)
  }

  if (hasNpm) logSuccess('npm installed')
  else {
    logError('npm not found')
    process.exit(1)
  }

  if (hasDocker) logSuccess('Docker installed')
  else {
    logError('Docker not found')
    log('\n  Please install Docker Desktop from https://docker.com/products/docker-desktop/', RED)
    process.exit(1)
  }

  // Check if Docker is running
  try {
    execSync('docker info', { stdio: 'pipe' })
    logSuccess('Docker is running')
  } catch {
    logError('Docker is not running')
    log('\n  Please start Docker Desktop and try again', RED)
    process.exit(1)
  }

  // Step 2: Environment file
  logStep('2/7', 'Setting up environment...')

  const envPath = path.join(ROOT, '.env')
  const envExamplePath = path.join(ROOT, '.env.example')

  if (!fs.existsSync(envPath)) {
    if (fs.existsSync(envExamplePath)) {
      fs.copyFileSync(envExamplePath, envPath)
      logSuccess('Created .env from .env.example')
    } else {
      logError('.env.example not found')
      process.exit(1)
    }
  } else {
    logSuccess('.env already exists')
  }

  // Step 3: Install dependencies
  logStep('3/7', 'Installing dependencies...')
  run('npm install')
  logSuccess('Dependencies installed')

  // Step 4: Start database
  logStep('4/7', 'Starting database...')
  run('docker compose up -d')

  log('  Waiting for database to be ready...', YELLOW)
  const dbReady = await waitForDb()

  if (dbReady) {
    logSuccess('Database is ready')
  } else {
    logError('Database failed to start')
    log('\n  Try: docker compose logs eppack-db', RED)
    process.exit(1)
  }

  // Step 5: Run migrations
  logStep('5/7', 'Running database migrations...')
  run('npx prisma db push')
  logSuccess('Database schema applied')

  // Step 6: Seed data
  logStep('6/7', 'Seeding demo data...')
  run('npx tsx prisma/seed.ts')
  logSuccess('Demo data seeded')

  // Step 7: Install Playwright
  logStep('7/7', 'Installing Playwright browsers (for PDF export)...')
  try {
    run('npx playwright install chromium', { silent: true })
    logSuccess('Playwright browsers installed')
  } catch {
    logWarn('Playwright install failed (PDF export may not work)')
    logWarn('Run manually: npx playwright install chromium')
  }

  // Done!
  console.log(`
${GREEN}╔═══════════════════════════════════════════════════════════╗
║                    ${BOLD}Setup Complete!${RESET}${GREEN}                         ║
╚═══════════════════════════════════════════════════════════╝${RESET}

${BOLD}Starting development server...${RESET}
`)

  console.log(`
${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}
${BOLD}  Open in browser:${RESET}  http://localhost:3000

${BOLD}  Demo Login Credentials:${RESET}
  ┌─────────────┬─────────────────────┬────────────┐
  │ Role        │ Email               │ Password   │
  ├─────────────┼─────────────────────┼────────────┤
  │ Admin       │ admin@demo.com      │ admin123   │
  │ SENCO       │ senco@demo.com      │ senco123   │
  │ Teacher     │ demo@example.com    │ demo123    │
  └─────────────┴─────────────────────┴────────────┘
${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}
`)

  // Start dev server
  const dev = spawn('npm', ['run', 'dev'], {
    stdio: 'inherit',
    shell: true
  })

  dev.on('close', (code) => {
    process.exit(code)
  })
}

main().catch((err) => {
  logError(err.message)
  process.exit(1)
})
