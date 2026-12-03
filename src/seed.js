'use strict';

/**
 * CLI за начални данни.
 *
 *   npm run seed    – инсталира, ако базата е празна
 *   npm run reset   – изтрива всичко и инсталира наново (чиста инсталация)
 *
 * Логиката е в src/install.js, за да може същата инсталация да се изпълни
 * автоматично и при стартиране на сървъра (важно за публикувано копие).
 */

const { init } = require('./db');
const { ADMIN, install, isInstalled, counts, wipe } = require('./install');

init();

const reset = process.argv.includes('--reset');

if (reset) {
  wipe();
  console.log('Базата е изчистена.');
} else if (isInstalled()) {
  console.log('Базата вече съдържа данни. Използвайте „npm run reset“ за чиста инсталация.');
  process.exit(0);
}

const result = install();

console.log('\nЧиста инсталация е създадена.');
console.log('  Институция:  ПИГ „Св. Климент Охридски“ – София');
console.log('  Директор:    Радослав Якимов');
console.log('  Учебна год.: 2026/2027');
console.log(`  Записи:      ${JSON.stringify(result || counts())}`);
console.log('\nАдминистративен профил:');
console.log(`  потребител: ${ADMIN.username}`);
console.log(`  парола:     ${ADMIN.password}`);
console.log('  роля:       системен администратор (пълен достъп)\n');
console.log('Сменете паролата след първия вход: Администрация → Потребители.\n');
