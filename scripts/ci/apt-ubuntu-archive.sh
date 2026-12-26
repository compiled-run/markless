#!/usr/bin/env bash
# Run as root before `playwright install-deps`, which runs `apt-get update` itself.
set -euo pipefail
. /etc/os-release

# A stalled mirror request waited out apt's 120 s default before apt tried the next mirror, 10 minutes in all on 2026-10-22.
printf 'Acquire::http::Timeout "10";\nAcquire::Retries "5";\n' > /etc/apt/apt.conf.d/99stalled-mirror

# Some AWS-hosted runners on image 20261207 start with no Ubuntu archive in apt's sources, only packages.microsoft.com.
configured=$(apt-get indextargets --no-release-info --format '$(SITE)' "Release: $VERSION_CODENAME" 'Component: universe' 'Identifier: Packages')
if [ -n "$configured" ]; then exit 0; fi

case "$(dpkg --print-architecture)" in
	amd64 | i386) archive=http://archive.ubuntu.com/ubuntu/ ;;
	*) archive=http://ports.ubuntu.com/ubuntu-ports/ ;;
esac
echo "::warning title=No Ubuntu archive in apt sources::This runner's apt lists no Ubuntu archive for $VERSION_CODENAME, so Playwright's packages cannot be found. Adding $archive."
cat > /etc/apt/sources.list.d/ubuntu-archive.sources <<SOURCES
Types: deb
URIs: $archive
Suites: $VERSION_CODENAME $VERSION_CODENAME-updates $VERSION_CODENAME-security
Components: main universe restricted multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
SOURCES
