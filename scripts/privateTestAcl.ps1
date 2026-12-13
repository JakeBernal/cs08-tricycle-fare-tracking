# CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
# Metadata only: never opens credential files. Restricted to our temporary tree.
param(
    [Parameter(Mandatory=$true)][ValidateSet('Protect','Verify')][string]$Mode,
    [Parameter(Mandatory=$true)][string]$LiteralPath
)
$ErrorActionPreference = 'Stop'
try {
    $target = [IO.Path]::GetFullPath($LiteralPath)
    $temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
    if (!$target.StartsWith($temp, [StringComparison]::OrdinalIgnoreCase)) { throw 'Outside temporary directory.' }
    $relative = $target.Substring($temp.Length)
    if (($relative.Split('\')[0]) -notmatch '^trike-v2-test-[a-zA-Z0-9_-]+$') { throw 'Unexpected private directory.' }
    $item = Get-Item -LiteralPath $target -Force
    $cursor = $item
    while ($cursor -and $cursor.FullName.Length -ge $temp.Length) {
        if ($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Reparse points are forbidden.' }
        if ($cursor -is [IO.FileInfo]) { $cursor = $cursor.Directory } else { $cursor = $cursor.Parent }
    }
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $system = [Security.Principal.SecurityIdentifier]::new('S-1-5-18')
    if ($Mode -eq 'Protect') {
        if ($item.PSIsContainer) {
            $acl = [Security.AccessControl.DirectorySecurity]::new()
            $inherit = [Security.AccessControl.InheritanceFlags]'ContainerInherit, ObjectInherit'
        } else {
            $acl = [Security.AccessControl.FileSecurity]::new()
            $inherit = [Security.AccessControl.InheritanceFlags]::None
        }
        $acl.SetOwner($sid)
        $acl.SetAccessRuleProtection($true, $false)
        foreach ($principal in @($sid, $system)) {
            $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
                $principal, [Security.AccessControl.FileSystemRights]::FullControl,
                $inherit, [Security.AccessControl.PropagationFlags]::None,
                [Security.AccessControl.AccessControlType]::Allow))
        }
        Set-Acl -LiteralPath $target -AclObject $acl
    }
    $actual = Get-Acl -LiteralPath $target
    if (!$actual.AreAccessRulesProtected -or $actual.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value) { throw 'Unprotected ACL or unexpected owner.' }
    $rules = @($actual.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]))
    foreach ($rule in $rules) {
        if ($rule.IsInherited -or $rule.AccessControlType -ne 'Allow' -or $rule.IdentityReference.Value -notin @($sid.Value, $system.Value)) { throw 'Unexpected access rule.' }
    }
    foreach ($principal in @($sid, $system)) {
        if (!($rules | Where-Object { $_.IdentityReference.Value -eq $principal.Value -and ($_.FileSystemRights -band [Security.AccessControl.FileSystemRights]::FullControl) -eq [Security.AccessControl.FileSystemRights]::FullControl })) { throw 'Missing required access rule.' }
    }
    Write-Output 'PASS: private ACL; current Windows user and SYSTEM only; inheritance disabled.'
} catch {
    Write-Error 'Private test ACL validation failed. Inspect ownership and permissions locally; no file contents were read.'
    exit 1
}
