let database;

function openDatabase() {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open('scentdesk-frontend-demo', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspace');
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        database = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close the other demo tabs and try again.'));
  }).catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}

export async function withWorkspace(seed, update, write) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('workspace', write ? 'readwrite' : 'readonly');
    const store = transaction.objectStore('workspace');
    const request = store.get('state');
    let result;
    let failure;
    request.onsuccess = () => {
      try {
        const workspace = request.result ?? seed();
        result = update(workspace);
        if (write) store.put(workspace, 'state');
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () =>
      reject(failure ?? transaction.error ?? new Error('Could not save demo data.'));
  });
}
