#!/usr/bin/env bash
# The Ubuntu packages Playwright's browsers need, for `install <browser>...` or, on main, `save` into the cached folder.
# See "Playwright's system packages and apt's sources" in docs/ci-process.md.
set -euo pipefail

packages="${GITHUB_WORKSPACE:-$PWD}-playwright-apt"
playwright() { pnpm --dir packages/vitest-browser exec playwright "$@"; }
# What the saved set is complete for: apt asks for other packages on another runner image or Playwright version.
made_for() { echo "${ImageVersion:?no runner image version} $(playwright --version)"; }

save() {
	rm -rf "$packages"
	echo 'APT::Keep-Downloaded-Packages "true";' | sudo tee /etc/apt/apt.conf.d/99keep-downloaded-packages
	sudo apt-get clean
	sudo scripts/ci/apt-ubuntu-archive.sh
	# Chromium first: a job without WebKit then installs only what Chromium needs.
	for browser in chromium webkit; do
		playwright install-deps "$browser"
		mkdir -p "$packages/$browser"
		find /var/cache/apt/archives -maxdepth 1 -name '*.deb' -exec sudo mv -t "$packages/$browser" {} +
	done
	if [ -z "$(find "$packages" -name '*.deb')" ]; then
		echo '::error title=No Playwright packages saved::apt kept none of the packages it installed.'
		exit 1
	fi
	made_for > "$packages/made-for.txt"
}

install() {
	if [ -f "$packages/made-for.txt" ] && [ "$(cat "$packages/made-for.txt")" = "$(made_for)" ]; then
		local debs=()
		for browser in "$@"; do
			while IFS= read -r deb; do debs+=("$deb"); done < <(find "$packages/$browser" -name '*.deb')
		done
		if [ ${#debs[@]} -eq 0 ]; then return; fi
		# With its sources in view, apt fetches these same packages from the mirror instead of reading the files.
		if sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends -o Dir::Etc::SourceList=/dev/null -o Dir::Etc::SourceParts=/dev/null "${debs[@]}"; then return; fi
		echo '::warning title=Saved Playwright packages did not install::Installing from the Ubuntu mirror instead.'
	fi
	echo "no saved packages for this runner image ($(made_for)); asking the Ubuntu mirror"
	if [ -d "$packages" ]; then find "$packages" -name '*.deb' -exec sudo cp -t /var/cache/apt/archives {} +; fi
	sudo scripts/ci/apt-ubuntu-archive.sh
	playwright install-deps "$@"
}

case "${1:-}" in
	save) save ;;
	install) shift; install "$@" ;;
	*) echo 'Usage: playwright-packages.sh save | install <browser>...' >&2; exit 2 ;;
esac
