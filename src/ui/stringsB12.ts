/** Words of recording, playback, flashcard study and the timer (batch 12a). */
const clipFmt = new Intl.DateTimeFormat('zh-HK', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

export const B12 = {
  record: '錄音', stopRec: '停止錄音', pauseRec: '暫停錄音', resumeRec: '繼續錄音', recordings: '錄音',
  recInsecure: '要用 https 網址（或由嗰度安裝）先錄到音', recUnsupported: '呢個瀏覽器錄唔到音', recDenied: '未准用咪高峰', recFailed: '開唔到錄音',
  recSaved: '錄音已儲存', recovered: '救回錄音', recoveredN: (n: number) => `救回 ${n} 段錄音`,
  clipName: (t: number) => clipFmt.format(new Date(t)),
  play: '播放', pausePlay: '暫停', back10: '倒後 10 秒', fwd10: '向前 10 秒', speed: '速度', seek: '進度',
  playModes: { off: '正常', dim: '淡出', spotlight: '聚光' } as Record<string, string>, follow: '跟住頁',
  noClips: '未有錄音', allRecordings: '全部錄音', includeRecordings: '包括錄音', backupGo: '備份',
  study: '溫習', reveal: '睇答案', ratings: ['再嚟', '難', '啱', '易'], ratingGlyphs: ['↺', '−', '✓', '★'],
  deleteClipQ: (name: string) => `刪除「${name}」？`, renameClip: (name: string) => `改名：${name}`, card: '問答卡', undoRating: '撤回評分', exitStudy: '離開',
  left: (n: number) => `尚餘 ${n}`, studyDone: '完成', nothingDue: '冇卡要溫',
  studyOptions: '溫習設定', orders: { due: '到期先', shuffle: '隨機', page: '頁次' } as Record<string, string>,
  newPerSession: '每次新卡', studyAll: '唔理到期', startStudy: '開始',
  statTotal: '卡', statDue: '今日到期', statNew: '新卡', statLearned: '學識', last14: '近 14 日',
  flashcard: '問答卡', newStudySet: '新溫習卡組', studySetName: '溫習卡', dueN: (n: number) => `${n} 張到期`,
  timer: '計時器', timerModes: { timer: '倒數', stopwatch: '秒錶', focus: '專注' } as Record<string, string>,
  start: '開始', pause: '暫停', resetTimer: '重設', lap: '分段', plusMin: '+1 分鐘', custom: '自訂', minutes: '分鐘',
  work: '專注', rest: '小休', rounds: '輪', chime: '提示聲', collapse: '收起', expand: '打開', timesUp: '時間到',
  dragTimer: '拖動',
};
