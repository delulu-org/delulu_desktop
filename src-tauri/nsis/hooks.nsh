!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\Classes\delulu"
  ${If} $UpdateMode <> 1
    RMDir /r "$LOCALAPPDATA\Delulu"
    RMDir /r "$LOCALAPPDATA\com.delulu.desktop"
    nsExec::ExecToLog 'cmdkey /delete:master_key.Delulu'
    nsExec::ExecToLog 'cmdkey /delete:cloud_session.Delulu'
  ${EndIf}
!macroend
