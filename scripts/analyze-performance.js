#!/usr/bin/env node

// Bundle Analysis Script
const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

console.log('🔍 Analyzing bundle size and performance...\n')

// 1. Build the application
console.log('📦 Building application...')
try {
  execSync('yarn build', { stdio: 'inherit' })
  console.log('✅ Build completed\n')
} catch (error) {
  console.error('❌ Build failed:', error.message)
  process.exit(1)
}

// 2. Analyze bundle
console.log('📊 Analyzing bundle...')
const buildDir = path.join(process.cwd(), '.next')

if (!fs.existsSync(buildDir)) {
  console.error('❌ Build directory not found')
  process.exit(1)
}

// 3. Check for large files
const findLargeFiles = (dir, threshold = 500000) => {
  // 500KB threshold
  const files = []

  const scanDirectory = (currentDir) => {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true })

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name)

      if (entry.isDirectory()) {
        scanDirectory(fullPath)
      } else if (entry.isFile()) {
        const stats = fs.statSync(fullPath)
        if (stats.size > threshold) {
          files.push({
            path: path.relative(process.cwd(), fullPath),
            size: (stats.size / 1024).toFixed(2) + ' KB',
          })
        }
      }
    }
  }

  scanDirectory(dir)
  return files
}

const largeFiles = findLargeFiles(buildDir)

if (largeFiles.length > 0) {
  console.log('\n⚠️  Large files detected:')
  largeFiles.forEach((file) => {
    console.log(`  ${file.path}: ${file.size}`)
  })
  console.log('\n💡 Consider code splitting or optimizing these files')
} else {
  console.log('✅ No unusually large files detected')
}

// 4. Performance recommendations
console.log('\n🚀 Performance Recommendations:')
console.log('  1. Enable gzip compression in production')
console.log('  2. Use Next.js Image optimization for all images')
console.log('  3. Implement proper caching strategies')
console.log('  4. Consider lazy loading for heavy components')
console.log('  5. Monitor Core Web Vitals in production')

console.log('\n✨ Analysis complete!')
