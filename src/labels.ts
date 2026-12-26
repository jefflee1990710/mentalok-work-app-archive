/** @module workarchive/labels — host language tags, with browser fallback in dev. */
const keys=['open','add','zip','extract','all','share','stop','until','failed','busy','preview','confirm','cancel','saved','files','limit','notice','empty','selection','clear'] as const;
const rows={
  en:'Open archive|Add file|Create ZIP|Extract selected|Extract all|Share with Agent · 60s|Stop sharing|Shared until|Operation failed. Check format, limits and permissions.|Working…|Text preview unavailable|Confirm|Cancel|Saved|Files|8 MiB total · 2 MiB/file · 512 entries|Choose each destination. Cancel to stop; saved files remain.|Browse offline|Selected|Clear',
  'zh-Hant':'開啟封存檔|加入檔案|建立 ZIP|解壓選取項目|全部解壓|分享給 Agent 60 秒|停止分享|分享至|操作失敗，請檢查格式、大小與權限。|處理中…|無法預覽文字|確認|取消|已儲存|檔案|總量 8 MiB · 單檔 2 MiB · 512 項|逐檔選擇儲存位置。取消即停止，已存檔案會保留。|離線瀏覽|已選取|清除',
  'zh-Hans':'打开压缩包|添加文件|创建 ZIP|解压所选|全部解压|分享给 Agent 60 秒|停止分享|分享到|操作失败，请检查格式、大小与权限。|处理中…|无法预览文本|确认|取消|已保存|文件|共 8 MiB · 单文件 2 MiB · 512 项|逐个选择保存位置。取消即停止，已保存的文件会保留。|离线浏览|已选|清空',
  ja:'アーカイブを開く|ファイルを追加|ZIP を作成|選択項目を展開|すべて展開|Agent と60秒共有|共有を停止|共有期限|形式、サイズ、権限を確認してください。|処理中…|テキスト表示不可|確認|キャンセル|保存済み|ファイル|合計 8 MiB · 各 2 MiB · 512 項目|保存先を個別に選択。中止しても保存済みのファイルは残ります。|オフライン閲覧|選択中|クリア',
  ko:'압축 파일 열기|파일 추가|ZIP 만들기|선택 항목 풀기|모두 풀기|Agent와 60초 공유|공유 중지|공유 종료|형식, 크기 및 권한을 확인하세요.|처리 중…|텍스트 미리 보기 불가|확인|취소|저장됨|파일|총 8 MiB · 파일당 2 MiB · 512개|각 저장 위치를 선택하세요. 취소해도 저장한 파일은 유지됩니다.|오프라인 탐색|선택됨|지우기',
  de:'Archiv öffnen|Datei hinzufügen|ZIP erstellen|Auswahl entpacken|Alle entpacken|60 s mit Agent teilen|Freigabe beenden|Freigabe bis|Format, Größe und Rechte prüfen.|In Arbeit…|Keine Textvorschau|Bestätigen|Abbrechen|Gespeichert|Dateien|8 MiB gesamt · 2 MiB/Datei · 512 Einträge|Ziel je Datei wählen. Bereits gespeicherte Dateien bleiben beim Abbruch erhalten.|Offline durchsuchen|Auswahl|Leeren',
  es:'Abrir archivo|Añadir archivo|Crear ZIP|Extraer selección|Extraer todo|Compartir con Agent 60 s|Dejar de compartir|Compartido hasta|Comprueba formato, tamaño y permisos.|Procesando…|Sin vista previa de texto|Confirmar|Cancelar|Guardados|Archivos|8 MiB en total · 2 MiB/archivo · 512 entradas|Elige cada destino. Al cancelar se conservan los archivos guardados.|Explorar sin conexión|Selección|Limpiar',
  fr:'Ouvrir une archive|Ajouter un fichier|Créer un ZIP|Extraire la sélection|Tout extraire|Partager avec Agent 60 s|Arrêter le partage|Partage jusqu’à|Vérifiez le format, la taille et les autorisations.|Traitement…|Aperçu du texte indisponible|Confirmer|Annuler|Enregistrés|Fichiers|8 Mio au total · 2 Mio/fichier · 512 entrées|Choisissez chaque destination. Les fichiers enregistrés sont conservés en cas d’annulation.|Parcourir hors ligne|Sélection|Effacer',
  pt:'Abrir arquivo|Adicionar arquivo|Criar ZIP|Extrair seleção|Extrair tudo|Compartilhar com Agent 60 s|Parar de compartilhar|Compartilhado até|Verifique o formato, tamanho e permissões.|Processando…|Sem prévia de texto|Confirmar|Cancelar|Salvos|Arquivos|8 MiB no total · 2 MiB/arquivo · 512 itens|Escolha cada destino. Cancelar mantém os arquivos já salvos.|Explorar offline|Seleção|Limpar',
  vi:'Mở tệp nén|Thêm tệp|Tạo ZIP|Giải nén mục đã chọn|Giải nén tất cả|Chia sẻ với Agent 60 giây|Dừng chia sẻ|Chia sẻ đến|Kiểm tra định dạng, dung lượng và quyền.|Đang xử lý…|Không thể xem trước văn bản|Xác nhận|Hủy|Đã lưu|Tệp|Tổng 8 MiB · 2 MiB/tệp · 512 mục|Chọn từng nơi lưu. Khi hủy, các tệp đã lưu vẫn được giữ lại.|Duyệt ngoại tuyến|Đã chọn|Xóa danh sách',
  th:'เปิดไฟล์บีบอัด|เพิ่มไฟล์|สร้าง ZIP|แตกไฟล์ที่เลือก|แตกไฟล์ทั้งหมด|แชร์กับ Agent 60 วินาที|หยุดแชร์|แชร์ถึง|ตรวจสอบรูปแบบ ขนาด และสิทธิ์|กำลังดำเนินการ…|ไม่สามารถแสดงข้อความ|ยืนยัน|ยกเลิก|บันทึกแล้ว|ไฟล์|รวม 8 MiB · 2 MiB/ไฟล์ · 512 รายการ|เลือกปลายทางทีละไฟล์ การยกเลิกจะไม่ลบไฟล์ที่บันทึกแล้ว|เรียกดูแบบออฟไลน์|เลือกแล้ว|ล้าง',
  id:'Buka arsip|Tambah berkas|Buat ZIP|Ekstrak pilihan|Ekstrak semua|Bagikan ke Agent 60 dtk|Berhenti berbagi|Dibagikan hingga|Periksa format, ukuran, dan izin.|Memproses…|Pratinjau teks tidak tersedia|Konfirmasi|Batal|Tersimpan|Berkas|Total 8 MiB · 2 MiB/berkas · 512 entri|Pilih tiap tujuan. Pembatalan tidak menghapus berkas yang tersimpan.|Jelajahi luring|Dipilih|Bersihkan',
};
export type Locale=keyof typeof rows;
export function localeOf(raw:string):Locale {
  if(/^zh/i.test(raw)) return /hant|tw|hk|mo/i.test(raw)?'zh-Hant':'zh-Hans';
  const key=raw.toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(rows,key)?key as Locale:'en';
}
export function labels(lang:Locale) {
  const values=rows[lang].split('|');
  return Object.fromEntries(keys.map((k,i)=>[k,values[i]])) as Record<typeof keys[number],string>;
}
export const managerLocale={'zh-Hans':'zh-CN','zh-Hant':'en-US',en:'en-US',ja:'ja-JP',ko:'ko-KR',de:'de-DE',es:'es-ES',fr:'fr-FR',pt:'pt-BR',vi:'vi-VN',th:'en-US',id:'en-US'} as const;
