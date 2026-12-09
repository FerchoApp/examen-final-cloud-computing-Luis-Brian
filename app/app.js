// Lee info.json, que genera el UserData de cada instancia al desplegarse
fetch('info.json', { cache: 'no-store' })
  .then(r => r.json())
  .then(info => {
    ['role', 'instanceId', 'az', 'privateIp', 'publicIp', 'deployedAt'].forEach(k => {
      const el = document.getElementById(k);
      if (el && info[k]) el.textContent = info[k];
    });
    document.getElementById('version').textContent = 'Versión ' + info.version;
    if (info.version === '2') document.body.classList.add('v2');
  })
  .catch(() => {
    document.getElementById('version').textContent = 'Sin datos de instancia';
  });
