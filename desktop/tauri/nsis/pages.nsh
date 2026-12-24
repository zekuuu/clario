; Shared layout for Clario's custom installation and removal screens.
Var ClarioDialog
Var ClarioTitleFont
Var ClarioLaunchCheckbox
Var ClarioDesktopCheckbox
Var ClarioRestartCheckbox
Var ClarioScopeCurrent
Var ClarioScopeAll
Var ClarioStartMenuCheckbox
Var ClarioStartMenuInput
Var DeleteAppDataCheckbox
Var DeleteAppDataCheckboxState

!macro ClarioPage TITLE SUBTITLE HERO
  !insertmacro MUI_HEADER_TEXT "${TITLE}" "${SUBTITLE}"
  nsDialogs::Create 1018
  Pop $ClarioDialog
  ${If} $ClarioDialog == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 12u 10u -12u 23u "${HERO}"
  Pop $0
  CreateFont $ClarioTitleFont "Segoe UI" "17" "600"
  SendMessage $0 ${WM_SETFONT} $ClarioTitleFont 1
!macroend

!macro ClarioShow
  ClarioSkin::Apply /NOUNLOAD
  nsDialogs::Show
  System::Call 'gdi32::DeleteObject(p $ClarioTitleFont)'
!macroend

Function ClarioApplySkin
  ClarioSkin::Apply /NOUNLOAD
FunctionEnd

Function un.ClarioApplySkin
  ClarioSkin::Apply /NOUNLOAD
FunctionEnd

Function ClarioWelcome
  Call SkipIfPassive
  !insertmacro ClarioPage "Clario Setup" "Version ${VERSION}  |  Spreadsheet validation" "Set up your workspace"
  ${NSD_CreateLabel} 12u 39u -12u 29u "Install or update Clario on this computer. Setup will check for an existing installation before you choose how to continue."
  Pop $0
  ${NSD_CreateLabel} 12u 78u -12u 15u "Your spreadsheets and sessions stay on this device."
  Pop $0
  ${NSD_CreateLabel} 12u 98u -12u 20u "Choose installation scope, location and shortcuts on the following screens."
  Pop $0
  !insertmacro ClarioShow
FunctionEnd

!if "${INSTALLMODE}" == "both"
Function ClarioScope
  ${If} $MultiUser.Privileges != "Admin"
  ${AndIf} $MultiUser.Privileges != "Power"
    Abort
  ${EndIf}
  Call ClarioPreserveScope
  !insertmacro ClarioPage "Installation scope" "Choose who can launch Clario on this computer." "Who can use Clario?"
  ${NSD_CreateLabel} 12u 37u -12u 20u "Each Windows account keeps its own private sessions and reports."
  Pop $0
  ${NSD_CreateRadioButton} 12u 65u -12u 15u "Only me"
  Pop $ClarioScopeCurrent
  ${NSD_CreateRadioButton} 12u 88u -12u 15u "All Windows users"
  Pop $ClarioScopeAll
  ${If} $MultiUser.InstallMode == "AllUsers"
    ${NSD_Check} $ClarioScopeAll
  ${Else}
    ${NSD_Check} $ClarioScopeCurrent
  ${EndIf}
  !insertmacro ClarioShow
FunctionEnd

Function ClarioScopeLeave
  ${NSD_GetState} $ClarioScopeAll $0
  ${If} $0 == ${BST_CHECKED}
    Call MultiUser.InstallMode.AllUsers
  ${Else}
    Call MultiUser.InstallMode.CurrentUser
  ${EndIf}
FunctionEnd
!endif

Function ClarioStartMenu
  Call SkipIfPassiveOrUpdating
  ${If} $AppStartMenuFolder == ""
    ReadRegStr $AppStartMenuFolder SHCTX "${UNINSTKEY}" "StartMenuFolder"
  ${EndIf}
  ${If} $AppStartMenuFolder == ""
    StrCpy $AppStartMenuFolder "${STARTMENUFOLDER}"
  ${EndIf}
  !insertmacro ClarioPage "Shortcuts" "Choose how to access Clario after setup." "Start menu preferences"
  ${NSD_CreateCheckbox} 12u 39u -12u 15u "Create Start menu shortcuts for Clario and its uninstaller"
  Pop $ClarioStartMenuCheckbox
  ${NSD_CreateLabel} 12u 66u -12u 12u "Start menu folder name"
  Pop $0
  StrCpy $0 $AppStartMenuFolder 1
  ${If} $0 == ">"
    StrCpy $1 "${STARTMENUFOLDER}"
  ${Else}
    StrCpy $1 $AppStartMenuFolder
    ${NSD_Check} $ClarioStartMenuCheckbox
  ${EndIf}
  ${NSD_CreateText} 12u 82u -12u 17u "$1"
  Pop $ClarioStartMenuInput
  ${NSD_CreateLabel} 12u 110u -12u 18u "A desktop shortcut is available at the end of setup."
  Pop $0
  ${NSD_OnClick} $ClarioStartMenuCheckbox ClarioStartMenuToggle
  Push $ClarioStartMenuCheckbox
  Call ClarioStartMenuToggle
  !insertmacro ClarioShow
FunctionEnd

Function ClarioStartMenuToggle
  Pop $0
  ${NSD_GetState} $ClarioStartMenuCheckbox $0
  EnableWindow $ClarioStartMenuInput $0
FunctionEnd

Function ClarioStartMenuLeave
  ${NSD_GetState} $ClarioStartMenuCheckbox $0
  ${If} $0 != ${BST_CHECKED}
    StrCpy $AppStartMenuFolder ">"
    Return
  ${EndIf}
  ${NSD_GetText} $ClarioStartMenuInput $0
  ${If} $0 == ""
    MessageBox MB_ICONEXCLAMATION "Enter a Start menu folder name, or clear the shortcut option."
    Abort
  ${EndIf}
  StrLen $2 $0
  StrCpy $3 0
  ${DoWhile} $3 < $2
    StrCpy $4 $0 1 $3
    ${StrLoc} $5 '<>:"/|?*' $4 ">"
    ${If} $5 != ""
      MessageBox MB_ICONEXCLAMATION "The Start menu folder name contains an invalid Windows character."
      Abort
    ${EndIf}
    IntOp $3 $3 + 1
  ${Loop}
  ; Resolve relative paths and confine the resulting folder to the Start menu.
  ; A custom name can include subfolders, but must never escape $SMPROGRAMS.
  System::Call 'kernel32::GetFullPathNameW(w "$SMPROGRAMS\$0", i ${NSIS_MAX_STRLEN}, w .r1, p 0) i.r2'
  ${If} $2 = 0
  ${OrIf} $2 >= ${NSIS_MAX_STRLEN}
    MessageBox MB_ICONEXCLAMATION "Enter a valid Start menu folder name."
    Abort
  ${EndIf}
  StrCpy $2 "$SMPROGRAMS\"
  StrLen $3 $2
  StrCpy $4 $1 $3
  ${If} $4 != $2
  ${OrIf} $1 == $2
    MessageBox MB_ICONEXCLAMATION "Choose a folder within the Windows Start menu."
    Abort
  ${EndIf}
  StrCpy $AppStartMenuFolder $1 "" $3
FunctionEnd

Function ClarioFinish
  Call SkipIfPassive
  !insertmacro ClarioPage "Clario Setup" "Installation complete" "Clario is ready"
  ${NSD_CreateLabel} 12u 39u -12u 20u "Setup completed successfully. Choose what happens next."
  Pop $0
  ${NSD_CreateCheckbox} 12u 67u -12u 15u "Open Clario after setup"
  Pop $ClarioLaunchCheckbox
  ${NSD_CreateCheckbox} 12u 88u -12u 15u "Create a desktop shortcut"
  Pop $ClarioDesktopCheckbox
  ${If} ${RebootFlag}
    ${NSD_CreateCheckbox} 12u 109u -12u 15u "Restart Windows now to complete setup"
    Pop $ClarioRestartCheckbox
  ${EndIf}
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:Finish"
  !insertmacro ClarioShow
FunctionEnd

Function ClarioFinishLeave
  ${NSD_GetState} $ClarioDesktopCheckbox $0
  ${If} $0 == ${BST_CHECKED}
    Call CreateClarioDesktopShortcut
  ${EndIf}
  ${If} ${RebootFlag}
    ${NSD_GetState} $ClarioRestartCheckbox $0
    ${If} $0 == ${BST_CHECKED}
      Reboot
    ${EndIf}
  ${EndIf}
  ${NSD_GetState} $ClarioLaunchCheckbox $0
  ${If} $0 == ${BST_CHECKED}
    Call RunMainBinary
  ${EndIf}
FunctionEnd

Function un.ClarioConfirm
  Call un.SkipIfPassive
  !insertmacro ClarioPage "Clario Uninstall" "Manage application and personal data" "Remove Clario?"
  ${NSD_CreateLabel} 12u 39u -12u 31u "The application and its shortcuts will be removed from this computer. Your saved sessions and reports are kept unless you choose to delete them."
  Pop $0
  ${NSD_CreateCheckbox} 12u 80u -12u 15u "Also remove my saved sessions and reports"
  Pop $DeleteAppDataCheckbox
  ${If} $DeleteAppDataCheckboxState = 1
    ${NSD_Check} $DeleteAppDataCheckbox
  ${EndIf}
  ${If} $MultiUser.InstallMode == "AllUsers"
    ${NSD_Uncheck} $DeleteAppDataCheckbox
    EnableWindow $DeleteAppDataCheckbox 0
    ${NSD_CreateLabel} 12u 101u -12u 18u "Machine-wide removal keeps personal data for each Windows account."
    Pop $0
  ${Else}
    ${NSD_CreateLabel} 12u 101u -12u 18u "Selecting this option permanently removes your marked local data folder."
    Pop $0
  ${EndIf}
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:Uninstall"
  !insertmacro ClarioShow
FunctionEnd

Function un.ClarioConfirmLeave
  ${NSD_GetState} $DeleteAppDataCheckbox $DeleteAppDataCheckboxState
FunctionEnd

Function un.ClarioFinish
  Call un.SkipIfPassive
  !insertmacro ClarioPage "Clario Uninstall" "Removal complete" "Clario has been removed"
  ${NSD_CreateLabel} 12u 39u -12u 27u "The application and its shortcuts have been removed. Personal data follows the choice you made before uninstalling."
  Pop $0
  ${If} ${RebootFlag}
    ${NSD_CreateCheckbox} 12u 80u -12u 15u "Restart Windows now to complete removal"
    Pop $ClarioRestartCheckbox
  ${EndIf}
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:Finish"
  !insertmacro ClarioShow
FunctionEnd

Function un.ClarioFinishLeave
  ${If} ${RebootFlag}
    ${NSD_GetState} $ClarioRestartCheckbox $0
    ${If} $0 == ${BST_CHECKED}
      Reboot
    ${EndIf}
  ${EndIf}
FunctionEnd
