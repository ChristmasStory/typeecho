import { contextBridge, ipcRenderer } from 'electron';

const api = {
  on: (channel: string, cb: (...args: any[]) => void) => {
    ipcRenderer.on(channel, (_event, ...args) => cb(...args));
  },
  send: (channel: string, ...args: any[]) => ipcRenderer.send(channel, ...args),
  invoke: (channel: string, ...args: any[]) => ipcRenderer.invoke(channel, ...args),
};

contextBridge.exposeInMainWorld('api', api);
