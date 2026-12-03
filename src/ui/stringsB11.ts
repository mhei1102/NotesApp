/** Words of elements, links, PDF text selection and custom tape (batch 11). */
export const B11 = {
  elements: '元素',
  elementSets: { recent: '最近', notes: '便條', stamps: '印章', marks: '箭嘴同符號', mindmap: '思維圖', study: '溫習圖' } as Record<string, string>,
  elementN: (n: number) => `元素 ${n}`,
  newSet: '新組合', mySet: '我的元素', deleteSet: '刪除組合', setUp: '向前', setDown: '向後',
  addAsElement: '加做元素', addTo: '加去', moveToSet: '搬去', deleteElement: '刪除元素', emptySet: '未有元素',
  link: '連結', addLink: '加連結', editLink: '改連結', removeLink: '移除連結', openLink: '打開',
  url: '網址', badUrl: '網址唔啱', backList: '返回', thisPage: '揀頁', otherNotebooks: '其他筆記簿',
  copyPageLink: '複製呢頁連結', linkCopied: '連結已複製', backTo: (n: number) => `返去第 ${n} 頁`, linkGone: '搵唔到嗰頁',
  selectText: '揀文字', copied: '已複製', underline: '底線', strike: '刪除線', highlight: '螢光',
  searchHere: '喺筆記簿搵', noText: '呢頁冇文字', markKinds: { highlight: '螢光', underline: '底線', strike: '刪除線' },
  tapeImage: '自訂圖案', addTapeImage: '加圖案', deleteTapeImage: '刪除圖案', removeAllTape: '移除全部膠紙',
  textMore: '更多文字設定',
};
