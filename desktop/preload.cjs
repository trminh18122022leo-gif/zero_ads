'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('sq',{command:msg=>ipcRenderer.send('sq:command',msg),onStatus:fn=>ipcRenderer.on('sq:status',(_e,data)=>fn(data)),onError:fn=>ipcRenderer.on('sq:error',(_e,msg)=>fn(msg)),onFocusSearch:fn=>ipcRenderer.on('sq:focus-search',()=>fn()),onTogglePalette:fn=>ipcRenderer.on('sq:toggle-palette',()=>fn())});
