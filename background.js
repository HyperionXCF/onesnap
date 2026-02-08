chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ snapshots: [] });
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'save-tabs') {
    saveCurrentTabs();
  }
});

async function saveCurrentTabs(customName = null) {
  try {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    
    const snapshot = {
      id: generateId(),
      timestamp: new Date().toISOString(),
      title: customName || generateSnapshotTitle(tabs),
      customName: customName || null,
      tabCount: tabs.length,
      tabs: tabs.map(tab => ({
        url: tab.url,
        title: tab.title,
        favIconUrl: tab.favIconUrl || null,
        active: tab.active || false,
        windowId: tab.windowId || null
      }))
    };

    const result = await chrome.storage.local.get(['snapshots']);
    const snapshots = result.snapshots || [];
    snapshots.unshift(snapshot);
    
    if (snapshots.length > 50) {
      snapshots.pop();
    }

    await chrome.storage.local.set({ snapshots });
    
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon.svg',
      title: 'TabSnap',
      message: `Saved ${tabs.length} tabs`
    });
  } catch (error) {
    console.error('Error saving tabs:', error);
  }
}

async function restoreSnapshot(snapshotId) {
  try {
    const result = await chrome.storage.local.get(['snapshots']);
    const snapshots = result.snapshots || [];
    const snapshot = snapshots.find(s => s.id === snapshotId);
    
    if (snapshot) {
      for (const tab of snapshot.tabs) {
        await chrome.tabs.create({ url: tab.url });
      }
    }
  } catch (error) {
    console.error('Error restoring tabs:', error);
    throw error;
  }
}

async function deleteSnapshot(snapshotId) {
  try {
    const result = await chrome.storage.local.get(['snapshots']);
    const snapshots = result.snapshots || [];
    const filteredSnapshots = snapshots.filter(s => s.id !== snapshotId);
    await chrome.storage.local.set({ snapshots: filteredSnapshots });
  } catch (error) {
    console.error('Error deleting snapshot:', error);
    throw error;
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  (async () => {
    try {
      if (request.action === 'restore') {
        await restoreSnapshot(request.snapshotId);
        sendResponse({ success: true });
      } else if (request.action === 'delete') {
        await deleteSnapshot(request.snapshotId);
        sendResponse({ success: true });
      } else if (request.action === 'restore-selected') {
        await restoreSelectedTabs(request.tabs);
        sendResponse({ success: true });
      } else if (request.action === 'save-with-name') {
        await saveCurrentTabs(request.customName);
        sendResponse({ success: true });
      } else if (request.action === 'update-snapshot-name') {
        await updateSnapshotName(request.snapshotId, request.newName);
        sendResponse({ success: true });
      }
    } catch (error) {
      console.error('Message handler error:', error);
      sendResponse({ success: false, error: error.message });
    }
  })();
  return true; // Keep message channel open for async response
});

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

async function restoreSelectedTabs(tabs) {
  try {
    for (const tab of tabs) {
      chrome.tabs.create({ url: tab.url });
    }
    
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon.svg',
      title: 'TabSnap',
      message: `Restored ${tabs.length} selected tabs`
    });
  } catch (error) {
    console.error('Error restoring selected tabs:', error);
  }
}

async function updateSnapshotName(snapshotId, newName) {
  try {
    const result = await chrome.storage.local.get(['snapshots']);
    const snapshots = result.snapshots || [];
    const snapshot = snapshots.find(s => s.id === snapshotId);
    
    if (snapshot) {
      snapshot.title = newName;
      snapshot.customName = newName;
      await chrome.storage.local.set({ snapshots });
    } else {
      throw new Error('Snapshot not found');
    }
  } catch (error) {
    console.error('Error updating snapshot name:', error);
    throw error;
  }
}

function generateSnapshotTitle(tabs) {
  const domains = tabs.map(tab => new URL(tab.url).hostname.replace('www.', ''));
  const uniqueDomains = [...new Set(domains)];
  const date = new Date().toLocaleDateString();
  
  if (uniqueDomains.length <= 3) {
    return `${uniqueDomains.join(', ')} - ${date}`;
  } else {
    return `${tabs.length} tabs - ${date}`;
  }
}