const maxSize = 20 * 1024 * 1024;
export const voltageImageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const previewTypes = [...voltageImageTypes, 'image/gif', 'application/pdf'];
const downloadPrefix = 'https://firebasestorage.googleapis.com/v0/b/equipment-maintenance-tr-fdae3.firebasestorage.app/o/';

export function isAttachmentUrl(url) {
  return typeof url === 'string' && url.startsWith(downloadPrefix);
}

export function canManageAttachments(role, duty) {
  return role === 'admin' && ['super admin', 'king admin'].includes(duty);
}

function validateAttachment(file) {
  if (!(file instanceof File) || !file.size || file.size > maxSize || file.name.length > 255) {
    throw Error('กรุณาเลือกไฟล์ขนาดไม่เกิน 20 MB และชื่อไม่เกิน 255 ตัวอักษร');
  }
}

export function weeklyFileMetadata(file) {
  const preview = previewTypes.includes(file.type);
  const disposition = preview ? 'inline' : 'attachment';
  const name = encodeURIComponent(file.name).replace(/[!'()*]/g, char =>
    '%' + char.charCodeAt(0).toString(16).toUpperCase()
  );
  return {
    contentType: preview ? file.type : 'application/octet-stream',
    contentDisposition: disposition + "; filename*=UTF-8''" + name
  };
}

async function removeFile(storage, ref) {
  try {
    await storage.deleteObject(ref);
  } catch (error) {
    if (error.code !== 'storage/object-not-found') throw error;
  }
}

// The server may have committed a write even if its response was lost.
async function discardUnpublishedFile({cloud, documentRef, assertAccess}, storage, ref) {
  try {
    assertAccess();
    const latest = await cloud.getDocFromServer(documentRef);
    if (latest.exists() && latest.data().path !== ref.fullPath) {
      assertAccess();
      await removeFile(storage, ref);
    }
  } catch (error) {
    console.warn('Could not verify or remove pending attachment:', error.code || error.message);
  }
}

// Publish the new path only if the attachment seen by the uploader is still current.
export async function replaceAttachment(options) {
  const {cloud, uid, documentRef, folder, previous, file, metadata, assertAccess} = options;
  validateAttachment(file);
  const storage = await cloud.loadStorage();
  assertAccess();
  const bucket = storage.getStorage();
  const path = folder + '/' + crypto.randomUUID();
  const ref = storage.ref(bucket, path);
  await storage.uploadBytes(ref, file, metadata);

  try {
    assertAccess();
    const url = await storage.getDownloadURL(ref);
    await cloud.runTransaction(cloud.db, async transaction => {
      const snapshot = await transaction.get(documentRef);
      assertAccess();
      const current = snapshot.exists() ? snapshot.data().path : null;
      if (current !== previous) throw Error('มีการอัปโหลดไฟล์ใหม่จากบัญชีอื่น กรุณาลองใหม่');
      transaction.set(documentRef, {
        name: file.name, path, url, updatedBy: uid, updatedAt: cloud.serverTimestamp()
      });
    });
  } catch (error) {
    await discardUnpublishedFile(options, storage, ref);
    throw error;
  }

  if (!previous) return;
  try {
    assertAccess();
    await removeFile(storage, storage.ref(bucket, previous));
  } catch (error) {
    return error.message;
  }
}
