; The `ruforge` terminal command. ruforge.exe edits only the per-user PATH (HKCU\Environment) and its
; own bin folder, so none of this needs admin. The exe does the PATH edit instead of NSIS because NSIS
; strings stop at 1024 characters and would cut a long PATH short.
!macro NSIS_HOOK_POSTINSTALL
  ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --register-path'
!macroend

; An update runs the old uninstaller with /UPDATE and then installs again; the PATH entry stays put.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --unregister-path'
  ${EndIf}
!macroend

; Uninstall keeps user data, but extensions are downloaded by the app and have no value without it.
; The bin lines catch a shim the exe couldn't remove, so the install folder can go too.
!macro NSIS_HOOK_POSTUNINSTALL
  RMDir /r "$LOCALAPPDATA\RuForge\extensions"
  ${If} $UpdateMode <> 1
    Delete "$INSTDIR\bin\ruforge.cmd"
    RMDir "$INSTDIR\bin"
    RMDir "$INSTDIR"
  ${EndIf}
!macroend
