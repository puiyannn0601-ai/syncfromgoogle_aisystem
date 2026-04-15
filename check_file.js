import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// 获取当前文件所在目录（ES模块中 __dirname 需要手动定义）
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 项目根目录：假设脚本放在项目根目录下运行，或者通过环境变量指定
const projectRoot = process.env.PROJECT_ROOT || process.cwd();
const filePath = path.resolve(projectRoot, 'src', 'ErrorBoundary.tsx');

console.log('Checking file:', filePath);

try {
  if (fs.existsSync(filePath)) {
    const stats = fs.statSync(filePath);
    console.log('✅ File exists');
    console.log('📄 Size:', stats.size, 'bytes');
    console.log('🕒 Modified:', stats.mtime);
    process.exit(0);
  } else {
    console.error('❌ File does NOT exist:', filePath);
    process.exit(1);  // 非零退出码，便于 CI 识别失败
  }
} catch (err) {
  console.error('⚠️ Error accessing file:', err.message);
  process.exit(2);
}