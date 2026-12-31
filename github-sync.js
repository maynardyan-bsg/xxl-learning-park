/* GitHub 手动云备份：浏览器加密后通过 Contents API 上传，或拉取后覆盖本地。 */
window.GitHubSync = (() => {
  const FORMAT = 'xxl-learning-park-backup';
  const VERSION = 1;
  const ITERATIONS = 250000;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  function cryptoApi(){
    const api = (typeof crypto !== 'undefined' && crypto) || (typeof window !== 'undefined' && window.crypto);
    if (!api || !api.subtle) throw new Error('当前浏览器不支持加密备份，请升级浏览器后重试');
    return api;
  }
  function bytesToBase64(bytes){
    let binary = '';
    for (let i=0; i<bytes.length; i+=0x8000){
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }
  function base64ToBytes(value){
    const binary = atob(String(value).replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i=0; i<binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  function utf8ToBase64(value){ return bytesToBase64(encoder.encode(value)); }
  function base64ToUtf8(value){ return decoder.decode(base64ToBytes(value)); }
  function validatePassphrase(passphrase){
    if (typeof passphrase !== 'string' || passphrase.length < 8){
      throw new Error('备份口令至少需要 8 个字符，请重新设置并牢记');
    }
  }
  async function deriveKey(passphrase, salt, iterations){
    const api = cryptoApi();
    const material = await api.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return api.subtle.deriveKey(
      {name:'PBKDF2', salt, iterations, hash:'SHA-256'},
      material, {name:'AES-GCM', length:256}, false, ['encrypt', 'decrypt']
    );
  }
  async function encryptBackup(payload, passphrase){
    validatePassphrase(passphrase);
    const api = cryptoApi();
    const salt = api.getRandomValues(new Uint8Array(16));
    const iv = api.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(passphrase, salt, ITERATIONS);
    const cipher = await api.subtle.encrypt({name:'AES-GCM', iv}, key, encoder.encode(JSON.stringify(payload)));
    return {
      format:FORMAT, version:VERSION, algorithm:'AES-256-GCM',
      kdf:{name:'PBKDF2', hash:'SHA-256', iterations:ITERATIONS, salt:bytesToBase64(salt)},
      cipher:{iv:bytesToBase64(iv), data:bytesToBase64(new Uint8Array(cipher))},
      createdAt:new Date().toISOString()
    };
  }
  async function decryptBackup(envelope, passphrase){
    validatePassphrase(passphrase);
    if (!envelope || envelope.format !== FORMAT || envelope.version !== VERSION
        || envelope.algorithm !== 'AES-256-GCM' || !envelope.kdf || !envelope.cipher){
      throw new Error('GitHub 上的文件不是有效的小小学习乐园备份');
    }
    const iterations = Number(envelope.kdf.iterations);
    if (!Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000){
      throw new Error('备份文件的加密参数无效');
    }
    try {
      const api = cryptoApi();
      const key = await deriveKey(passphrase, base64ToBytes(envelope.kdf.salt), iterations);
      const plain = await api.subtle.decrypt(
        {name:'AES-GCM', iv:base64ToBytes(envelope.cipher.iv)}, key, base64ToBytes(envelope.cipher.data)
      );
      const backup = JSON.parse(decoder.decode(plain));
      validateBackup(backup, Object.keys(backup.profiles || {}));
      return backup;
    } catch(error){
      if (error && /备份口令|备份文件|加密参数/.test(error.message || '')) throw error;
      throw new Error('备份口令不正确，或者 GitHub 上的备份文件已损坏');
    }
  }
  function collectBackup(storage, profileIds){
    const allowed = profileIds.map(String);
    const profiles = {};
    for (const id of allowed){
      profiles[id] = {};
      const prefix = `xxl4-${id}-`;
      for (let i=0; i<storage.length; i++){
        const key = storage.key(i);
        if (key && key.startsWith(prefix)) profiles[id][key.slice(prefix.length)] = storage.getItem(key);
      }
    }
    return {
      format:FORMAT, version:VERSION, schemaVersion:2,
      createdAt:new Date().toISOString(),
      activeProfile:storage.getItem('xxl4-active') || '',
      profiles
    };
  }
  function validateBackup(backup, profileIds){
    if (!backup || backup.format !== FORMAT || backup.version !== VERSION
        || !backup.profiles || typeof backup.profiles !== 'object' || Array.isArray(backup.profiles)){
      throw new Error('备份内容格式无效');
    }
    const allowed = new Set(profileIds.map(String));
    for (const [profileId, entries] of Object.entries(backup.profiles)){
      if (!allowed.has(profileId) || !entries || typeof entries !== 'object' || Array.isArray(entries)){
        throw new Error('备份中包含无法识别的孩子档案');
      }
      for (const [suffix, value] of Object.entries(entries)){
        if (!/^[a-z0-9-]{1,40}$/i.test(suffix) || typeof value !== 'string'){
          throw new Error('备份中的本地数据格式无效');
        }
        if (value.length > 2000000) throw new Error('备份中的单项数据过大');
      }
    }
    return backup;
  }
  function applyBackup(storage, backup, profileIds){
    const ids = profileIds.map(String);
    validateBackup(backup, ids);
    const toRemove = [];
    for (let i=0; i<storage.length; i++){
      const key = storage.key(i);
      if (key && ids.some(id => key.startsWith(`xxl4-${id}-`))) toRemove.push(key);
    }
    toRemove.forEach(key => storage.removeItem(key));
    for (const [profileId, entries] of Object.entries(backup.profiles)){
      for (const [suffix, value] of Object.entries(entries)){
        storage.setItem(`xxl4-${profileId}-${suffix}`, value);
      }
    }
    if (backup.activeProfile && ids.includes(backup.activeProfile)){
      storage.setItem('xxl4-active', backup.activeProfile);
    } else {
      storage.removeItem('xxl4-active');
    }
    return {profiles:Object.keys(backup.profiles).length, bytes:JSON.stringify(backup).length};
  }
  function normalizeConfig(config){
    const value = config || {};
    const owner = String(value.owner || '').trim();
    const repo = String(value.repo || '').trim();
    const branch = String(value.branch || 'main').trim() || 'main';
    const path = String(value.path || 'learning-backup.enc.json').trim().replace(/^\/+/, '');
    const token = String(value.token || '').trim();
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner)) throw new Error('GitHub 用户名格式不正确');
    if (!/^[A-Za-z0-9._-]{1,100}$/.test(repo)) throw new Error('GitHub 仓库名格式不正确');
    if (!/^[A-Za-z0-9._/-]{1,150}$/.test(branch) || branch.includes('..')) throw new Error('GitHub 分支名格式不正确');
    if (!path || !/^[A-Za-z0-9._/-]{1,180}$/.test(path)
        || path.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('备份文件路径格式不正确');
    if (!token) throw new Error('请填写 GitHub Fine-grained Token');
    return {owner, repo, branch, path, token};
  }
  function contentsUrl(config, includeRef = true){
    const normalized = normalizeConfig(config);
    const path = normalized.path.split('/').map(encodeURIComponent).join('/');
    return `https://api.github.com/repos/${encodeURIComponent(normalized.owner)}/${encodeURIComponent(normalized.repo)}/contents/${path}`
      + (includeRef ? `?ref=${encodeURIComponent(normalized.branch)}` : '');
  }
  function githubError(status, message){
    if (status === 401) return new Error('GitHub Token 无效或已过期，请重新生成');
    if (status === 403) return new Error('GitHub 拒绝访问，请检查 Token 是否具有该私有仓库的 Contents 读写权限');
    if (status === 404) return new Error('找不到 GitHub 仓库、分支或备份文件，请检查用户名、仓库名和分支');
    if (status === 409) return new Error('GitHub 上的备份刚被其他设备更新，请重新拉取或再上传一次');
    return new Error(message || ('GitHub 请求失败（'+status+'）'));
  }
  async function request(config, method, body, fetchImpl){
    const fn = fetchImpl || fetch;
    const response = await fn(contentsUrl(config, method === 'GET'), {
      method,
      cache:'no-store',
      headers:{
        'Accept':'application/vnd.github+json',
        'Authorization':'Bearer '+normalizeConfig(config).token,
        'X-GitHub-Api-Version':'2022-11-28',
        ...(body ? {'Content-Type':'application/json'} : {})
      },
      ...(body ? {body:JSON.stringify(body)} : {})
    });
    let data = null;
    try { data = await response.json(); } catch(e){}
    return {response, data};
  }
  async function getRemoteFile(config, fetchImpl){
    const {response, data} = await request(config, 'GET', null, fetchImpl);
    if (response.status === 404) return null;
    if (!response.ok) throw githubError(response.status, data && data.message);
    if (!data || typeof data.content !== 'string') throw new Error('GitHub 返回的备份文件格式无效');
    return {sha:data.sha, text:base64ToUtf8(data.content)};
  }
  async function uploadBackup(config, backup, passphrase, fetchImpl){
    const normalized = normalizeConfig(config);
    validatePassphrase(passphrase);
    const envelope = await encryptBackup(backup, passphrase);
    const text = JSON.stringify(envelope);
    const remote = await getRemoteFile(normalized, fetchImpl);
    const body = {
      message:'Backup learning data '+new Date().toISOString(),
      content:utf8ToBase64(text),
      branch:normalized.branch
    };
    if (remote && remote.sha) body.sha = remote.sha;
    const {response, data} = await request(normalized, 'PUT', body, fetchImpl);
    if (!response.ok) throw githubError(response.status, data && data.message);
    return {
      createdAt:envelope.createdAt, bytes:text.length,
      commit:(data && data.commit && data.commit.sha) || '',
      fileSha:(data && data.content && data.content.sha) || ''
    };
  }
  async function downloadBackup(config, passphrase, fetchImpl){
    const normalized = normalizeConfig(config);
    validatePassphrase(passphrase);
    const remote = await getRemoteFile(normalized, fetchImpl);
    if (!remote) throw new Error('GitHub 上还没有备份文件，请先在这台设备上传一次');
    let envelope;
    try { envelope = JSON.parse(remote.text); }
    catch(e){ throw new Error('GitHub 上的备份文件不是有效 JSON'); }
    const backup = await decryptBackup(envelope, passphrase);
    backup.backupCreatedAt = envelope.createdAt || backup.createdAt;
    return backup;
  }
  function parseBackupFileText(text, profileIds){
    let data;
    try { data = JSON.parse(String(text || '')); }
    catch(e){ throw new Error('备份文件不是有效的 JSON 格式，请选择导出的 .json 备份文件'); }
    if (data && data.algorithm === 'AES-256-GCM' && data.cipher){
      throw new Error('这是加密的 GitHub 云备份文件，请使用「GitHub 云备份」并输入口令恢复');
    }
    validateBackup(data, profileIds);
    return data;
  }
  return {
    collectBackup, validateBackup, applyBackup, parseBackupFileText,
    encryptBackup, decryptBackup,
    normalizeConfig, uploadBackup, downloadBackup
  };
})();
