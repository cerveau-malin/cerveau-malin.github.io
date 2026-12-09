// offline-features.js — à inclure dans index.html : <script src="/offline-features.js"></script>

// 1) Activer le mode hors ligne
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(console.error);
  });
}

// 2) Historique des discussions IA, stocké sur le téléphone (IndexedDB)
const CMHistory = (() => {
  const DB = 'cerveau-malin', STORE = 'chats';

  function open() {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        const s = r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        s.createIndex('rubrique', 'rubrique');
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }

  // À appeler après chaque réponse de l'IA :
  // CMHistory.save('Mathématiques', 'ma question', 'la réponse');
  async function save(rubrique, question, reponse) {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).add({ rubrique, question, reponse, date: Date.now() });
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  }

  // Lire l'historique d'une rubrique (ou tout si rubrique omise), du plus récent au plus ancien
  async function list(rubrique) {
    const db = await open();
    return new Promise((res, rej) => {
      const req = db.transaction(STORE).objectStore(STORE).getAll();
      req.onsuccess = () => {
        let items = req.result;
        if (rubrique) items = items.filter((i) => i.rubrique === rubrique);
        res(items.sort((a, b) => b.date - a.date));
      };
      req.onerror = () => rej(req.error);
    });
  }

  return { save, list };
})();

// 3) Télécharger un cours pour l'avoir sans Internet
// Exemple : CMOffline.downloadCourse(['/cours/maths-1.html', '/audio/maths-1.mp3']);
const CMOffline = {
  async downloadCourse(urls) {
    const reg = await navigator.serviceWorker.ready;
    reg.active.postMessage({ type: 'DOWNLOAD_COURSE', urls });
  }
};

// 4) Prévenir l'élève quand la connexion change
window.addEventListener('offline', () => console.log('Hors connexion : leçons et historique disponibles'));
window.addEventListener('online', () => console.log('Connexion rétablie'));
