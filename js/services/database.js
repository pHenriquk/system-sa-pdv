const DATABASE_NAME = "system-sa-local";
const DATABASE_VERSION = 1;

let databasePromise;
let databaseConnection;

function openDatabase() {
  if (!("indexedDB" in window)) {
    return Promise.reject(
      new Error("Este navegador não oferece suporte ao armazenamento local."),
    );
  }

  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

      request.onupgradeneeded = () => {
        const database = request.result;

        if (!database.objectStoreNames.contains("users")) {
          const users = database.createObjectStore("users", {
            keyPath: "id",
            autoIncrement: true,
          });
          users.createIndex("email", "email", { unique: true });
        }

        if (!database.objectStoreNames.contains("products")) {
          const products = database.createObjectStore("products", {
            keyPath: "id",
            autoIncrement: true,
          });
          products.createIndex("name", "name", { unique: false });
        }

        if (!database.objectStoreNames.contains("sales")) {
          const sales = database.createObjectStore("sales", {
            keyPath: "id",
            autoIncrement: true,
          });
          sales.createIndex("dateKey", "dateKey", { unique: false });
          sales.createIndex("soldAt", "soldAt", { unique: false });
        }
      };

      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        databaseConnection = database;
        resolve(database);
      };

      request.onerror = () => {
        databasePromise = undefined;
        reject(
          request.error ??
            new Error("Não foi possível abrir o banco de dados local."),
        );
      };
    });
  }

  return databasePromise;
}

export function closeDatabase() {
  databaseConnection?.close();
  databaseConnection = undefined;
  databasePromise = undefined;
}

export function transact(storeNames, mode, action) {
  return openDatabase().then(
    (database) =>
      new Promise((resolve, reject) => {
        let transaction;
        let result;
        let operationError;

        try {
          transaction = database.transaction(storeNames, mode);
        } catch (error) {
          reject(error);
          return;
        }

        transaction.oncomplete = () => resolve(result);
        transaction.onerror = () => {
          operationError ??= transaction.error;
        };
        transaction.onabort = () => {
          reject(
            operationError ??
              transaction.error ??
              new Error("A operação local foi cancelada."),
          );
        };

        const control = {
          setResult(value) {
            result = value;
          },
          fail(error) {
            operationError = error;
            try {
              transaction.abort();
            } catch {
              reject(error);
            }
          },
        };

        try {
          action(transaction, control);
        } catch (error) {
          control.fail(error);
        }
      }),
  );
}

export function getAll(storeName) {
  return transact(storeName, "readonly", (transaction, control) => {
    const request = transaction.objectStore(storeName).getAll();
    request.onsuccess = () => control.setResult(request.result);
  });
}

export function getById(storeName, id) {
  return transact(storeName, "readonly", (transaction, control) => {
    const request = transaction.objectStore(storeName).get(id);
    request.onsuccess = () => control.setResult(request.result);
  });
}

export function getByIndex(storeName, indexName, value) {
  return transact(storeName, "readonly", (transaction, control) => {
    const request = transaction
      .objectStore(storeName)
      .index(indexName)
      .get(value);
    request.onsuccess = () => control.setResult(request.result);
  });
}

export function countRecords(storeName) {
  return transact(storeName, "readonly", (transaction, control) => {
    const request = transaction.objectStore(storeName).count();
    request.onsuccess = () => control.setResult(request.result);
  });
}

export function addRecord(storeName, record) {
  return transact(storeName, "readwrite", (transaction, control) => {
    const request = transaction.objectStore(storeName).add(record);
    request.onsuccess = () => control.setResult(request.result);
  });
}

export function putRecord(storeName, record) {
  return transact(storeName, "readwrite", (transaction, control) => {
    const request = transaction.objectStore(storeName).put(record);
    request.onsuccess = () => control.setResult(request.result);
  });
}

export function deleteRecord(storeName, id) {
  return transact(storeName, "readwrite", (transaction, control) => {
    const request = transaction.objectStore(storeName).delete(id);
    request.onsuccess = () => control.setResult(true);
  });
}
