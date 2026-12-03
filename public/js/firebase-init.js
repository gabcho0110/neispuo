/**
 * Firebase – клиентска инициализация.
 * Използва се за аналитика и (по избор) за Firebase Hosting.
 * ВАЖНО: Firebase НЕ замества backend-а на системата – данните се съхраняват
 * в релационната база на Node.js услугата. Конфигурацията по-долу е публична
 * (web config) и не съдържа тайни; достъпът се контролира от Firebase правилата.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAnalytics, isSupported } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-analytics.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyCocmWogwFPGu2J5CDnaq11UTs69yIz6KM',
  authDomain: 'neispuo-9348f.firebaseapp.com',
  databaseURL: 'https://neispuo-9348f-default-rtdb.firebaseio.com',
  projectId: 'neispuo-9348f',
  storageBucket: 'neispuo-9348f.firebasestorage.app',
  messagingSenderId: '100876600409',
  appId: '1:100876600409:web:da9d8275f43173557c1d48',
  measurementId: 'G-05PMS7BSMQ',
};

export const firebaseApp = initializeApp(firebaseConfig);

// Аналитиката се стартира само в поддържана среда и не блокира приложението.
isSupported()
  .then((supported) => {
    if (supported) {
      getAnalytics(firebaseApp);
    }
  })
  .catch(() => {
    /* среди без поддръжка (напр. офлайн) – пропускаме */
  });

window.__firebaseApp = firebaseApp;
