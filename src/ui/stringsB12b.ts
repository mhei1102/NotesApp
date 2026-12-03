/** Words of scroll modes, presentation, split view and whiteboards (batch 12b). */
export const B12B = {
  scrollMode: '翻頁方式',
  scrollModes: { vertical: '直捲', horizontal: '橫捲', vpaged: '直翻', hpaged: '橫翻' } as Record<string, string>,
  present: '簡報', exitPresent: '離開簡報', laserDot: '雷射點', tempPen: '筆', keepInk: '保留筆跡',
  prevPage: '上一頁', nextPage: '下一頁',
  split: '分割畫面', openBeside: '喺旁邊打開', swapPanes: '對調', closePane: '關閉', divider: '分隔線', recent: '最近',
  whiteboard: '白板', newWhiteboard: '新白板', fitContent: '顯示全部', backToCentre: '返中間', miniMap: '小地圖',
  boardColor: '底色', boardPattern: '格仔',
  boardPatterns: { blank: '無', dots: '點', grid: '格' } as Record<string, string>,
  exportArea: '範圍', areaContent: '全部內容', areaView: '而家見到',
  scaledNote: (pct: number) => `太大，已縮到 ${pct}%`,
};
