; Sessions are private to the Windows account. The installer never grants
; access to a shared application data directory. Keep data on updates.
!define CLARIO_DATA_MARKER ".clario-data-folder"

!macro NSIS_HOOK_POSTINSTALL
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ${If} $MultiUser.InstallMode == "AllUsers"
    StrCpy $DeleteAppDataCheckboxState 0
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${GetOptions} $CMDLINE "/DELETEAPPDATA" $R0
  ${IfNot} ${Errors}
    StrCpy $DeleteAppDataCheckboxState 1
  ${EndIf}

  ; A machine-wide elevated uninstaller must not delete another user's data.
  ${If} $MultiUser.InstallMode != "AllUsers"
  ${AndIf} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
  ${AndIf} ${FileExists} "$LOCALAPPDATA\Clario\data\${CLARIO_DATA_MARKER}"
    RMDir /r "$LOCALAPPDATA\Clario\data"
  ${EndIf}
!macroend
