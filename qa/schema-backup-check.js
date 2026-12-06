// 仅验证旧 schema 载入后会先写一份 preupgrade 原始快照
(async () => {
  const { store } = window.__ff;
  return {
    version: store.get().version,
    tasks: store.get().tasks.length,
    sessions: store.get().sessions.length,
  };
})();
