; The installer of 3AM for Windows. It needs no rights of an administrator and touches nothing but
;   %LOCALAPPDATA%\Programs\3AM     the program and its licences
;   the start menu                  one shortcut
;   the list of installed programs  one entry, for this person only
; build/windows.mjs makes it, with the names below.
;   VERSION  0.1.0      FROM  the packed folder      ICON  an .ico      TO  the file to write

Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel user
ManifestDPIAware true

!include "MUI2.nsh"
!include "FileFunc.nsh"

!define LISTED "Software\Microsoft\Windows\CurrentVersion\Uninstall\3AM"

Name "3AM"
OutFile "${TO}"
BrandingText "3AM ${VERSION}"
InstallDir "$LOCALAPPDATA\Programs\3AM"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "3AM"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Installer of 3AM"
VIAddVersionKey "LegalCopyright" "MIT, see LICENSE.txt"

!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_WELCOMEPAGE_TEXT "$(Welcome)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TEXT "$(Finish)"
!define MUI_FINISHPAGE_RUN "$INSTDIR\3am.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(Open)"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

; The first one is taken when Windows speaks neither.
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Vietnamese"

LangString Welcome ${LANG_ENGLISH} "This puts 3AM into a folder of your own account, with a shortcut in the start menu. It does not need the password of an administrator, and nothing starts by itself.$\r$\n$\r$\n3AM also needs git, and Node.js to run the tests of the practice project."
LangString Welcome ${LANG_VIETNAMESE} "3AM được chép vào thư mục trong tài khoản của bạn, kèm một lối tắt ở menu Start. Không cần mật khẩu quản trị, và không có gì tự chạy khi mở máy.$\r$\n$\r$\n3AM còn cần git, và Node.js để chạy test của dự án tập."
LangString Finish ${LANG_ENGLISH} "3AM is in the start menu. It opens a window with text, and then its page in your browser. It runs as long as that window is open."
LangString Finish ${LANG_VIETNAMESE} "3AM nằm trong menu Start. Nó mở một cửa sổ chữ, rồi mở trang trong trình duyệt. Còn mở cửa sổ đó thì 3AM còn chạy."
LangString Open ${LANG_ENGLISH} "Open 3AM now"
LangString Open ${LANG_VIETNAMESE} "Mở 3AM ngay"
LangString Running ${LANG_ENGLISH} "3AM is still running. Close its window, then press Retry."
LangString Running ${LANG_VIETNAMESE} "3AM đang chạy. Đóng cửa sổ của nó rồi bấm Thử lại (Retry)."
LangString Leave ${LANG_ENGLISH} "Also take away your jobs, practice copies, team and the keys that 3AM remembers?$\r$\n$\r$\nJobs and practice copies go to the recycle bin. Your own projects stay where they are.$\r$\n$\r$\nChoose No to find everything again when you install 3AM once more."
LangString Leave ${LANG_VIETNAMESE} "Xóa luôn các việc, bản tập, đội của bạn và key mà 3AM đang nhớ?$\r$\n$\r$\nCác việc và bản tập vào Thùng rác. Dự án của bạn vẫn nằm nguyên chỗ cũ.$\r$\n$\r$\nChọn Không (No) thì lần sau cài lại vẫn còn đủ."
LangString Stayed ${LANG_ENGLISH} "Some of it could not be taken away. Press Show details to see what. 3AM stays installed, so that you can try again."
LangString Stayed ${LANG_VIETNAMESE} "Có thứ chưa xóa được. Bấm Hiện chi tiết để biết là gì. 3AM vẫn còn đó để bạn thử lại."

; A program that runs cannot be opened for writing.
!macro WaitUntilClosed
  again:
    IfFileExists "$INSTDIR\3am.exe" 0 free
    ClearErrors
    FileOpen $0 "$INSTDIR\3am.exe" a
    IfErrors 0 closed
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(Running)" /SD IDCANCEL IDRETRY again
    SetErrorLevel 3
    Abort
  closed:
    FileClose $0
  free:
!macroend

Section
  !insertmacro WaitUntilClosed
  SetOutPath "$INSTDIR"
  File "${FROM}\*.*"
  File "/oname=3am.ico" "${ICON}"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateShortcut "$SMPROGRAMS\3AM.lnk" "$INSTDIR\3am.exe" "" "$INSTDIR\3am.ico"
  WriteRegStr HKCU "${LISTED}" "DisplayName" "3AM"
  WriteRegStr HKCU "${LISTED}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${LISTED}" "DisplayIcon" "$INSTDIR\3am.ico"
  WriteRegStr HKCU "${LISTED}" "Publisher" "Floor Six"
  WriteRegStr HKCU "${LISTED}" "URLInfoAbout" "https://github.com/mrchaosdev/floor-six"
  WriteRegStr HKCU "${LISTED}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${LISTED}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${LISTED}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${LISTED}" "NoModify" 1
  WriteRegDWORD HKCU "${LISTED}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${LISTED}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  !insertmacro WaitUntilClosed
  ; Without anybody to ask, what belongs to the person stays, unless it is started with /ALL.
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/ALL" $1
  IfErrors 0 all
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$(Leave)" /SD IDNO IDNO keep
  all:
    nsExec::ExecToLog '"$INSTDIR\3am.exe" --leave --yes'
    Pop $0
    StrCmp $0 "0" keep
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(Stayed)" /SD IDOK
    SetErrorLevel 4
    Abort
  keep:
  ; By name: whatever else somebody put into this folder is not ours to delete.
  Delete "$INSTDIR\3am.exe"
  Delete "$INSTDIR\3am.ico"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\DOC-TRUOC.md"
  Delete "$INSTDIR\LICENSE.txt"
  Delete "$INSTDIR\LICENSE-BUSYBOX.md"
  Delete "$INSTDIR\LICENSE-GPL-2.txt"
  Delete "$INSTDIR\LICENSES-PAGE.md"
  Delete "$INSTDIR\LICENSES-SERVER.txt"
  Delete "$INSTDIR\uninstall.exe"
  SetOutPath "$TEMP"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\3AM.lnk"
  DeleteRegKey HKCU "${LISTED}"
SectionEnd
