#!/bin/bash
# PicoCam guided installer for Linux and macOS. Nothing to download first; paste this into a terminal:
#
#   curl -fsSL https://raw.githubusercontent.com/anand34577/luckfox-picocam/main/install.sh | bash
#
# It finds the board (USB cable or network), offers to give your PC the address it needs, downloads the newest release, checks it
# and installs it. PICOCAM_BOARD=192.168.1.64 in front of "bash" skips the search.
main() {
	set -e
	REPO=anand34577/luckfox-picocam
	USB=172.32.0.93
	# this script arrives through a pipe, so questions have to use the terminal itself
	{ : </dev/tty; } 2>/dev/null || { echo "!! run this in a terminal"; exit 1; }
	ask() { printf '%s ' "$1" >/dev/tty; IFS= read -r REPLY </dev/tty; }
	for c in ssh ssh-keyscan curl gunzip; do
		command -v $c >/dev/null 2>&1 || { echo "!! '$c' is missing. Install it (package openssh-client, curl or gzip) and run this again"; exit 1; }
	done
	answers() { ssh-keyscan -T 3 "$1" 2>/dev/null | grep -q .; }
	usb_link() { # the board shows up as a USB network adapter
		for d in /sys/class/net/*/device/driver; do
			case "$(basename "$(readlink -f "$d" 2>/dev/null)")" in
			rndis_host | cdc_ether | cdc_ncm) d=${d#/sys/class/net/}; echo "${d%%/*}"; return ;;
			esac
		done
	}

	echo
	echo "PicoCam installer"
	echo

	# ---- 1. find the board
	BOARD=${PICOCAM_BOARD:-}
	if [ -z "$BOARD" ]; then
		echo "1/3  Looking for the board on the USB cable..."
		[ "$(uname -s)" = Darwin ] && echo "     (macOS has no driver for the USB connection: use a board with a network cable)"
	fi
	while [ -z "$BOARD" ]; do
		answers $USB && { BOARD=$USB; break; }
		IF=$(usb_link)
		if [ -n "$IF" ] && ! ip -4 addr show dev "$IF" | grep -q 'inet 172\.32\.0\.'; then
			echo "     Found a USB network adapter: $IF. Your PC still needs an address on this cable (172.32.0.100)."
			ask "     Set it now? sudo may ask for your own password [Y/n]"
			case "$REPLY" in
			[nN]*) ;;
			*)
				sudo ip addr add 172.32.0.100/24 dev "$IF" </dev/tty && sudo ip link set "$IF" up </dev/tty || true
				sleep 3
				answers $USB && { BOARD=$USB; break; }
				;;
			esac
		fi
		echo "     The board does not answer at $USB."
		echo "     - USB: use a data cable (many only charge) and wait 30 seconds after plugging in."
		echo "     - Network cable: look up the address of the board in your router."
		ask "     Press Enter to look again, type the address of the board, or q to stop:"
		case "$REPLY" in
		q) exit 1 ;;
		'') ;;
		*[!A-Za-z0-9.-]* | -*) echo "     That is not an address." ;;
		*) answers "$REPLY" && BOARD=$REPLY || echo "     Nothing answers at $REPLY (SSH, port 22)." ;;
		esac
	done
	echo "     Board: $BOARD"

	# ---- 2. download and install (tools/deploy.sh of the project does the work)
	echo
	echo "2/3  Installing. When asked for a password, type: luckfox   (nothing appears while you type)"
	echo "     If PicoCam ran on this board before, it is the admin password you chose."
	TMP=$(mktemp -d)
	trap 'rm -rf "$TMP"' EXIT
	mkdir -p "$TMP/tools"
	curl -fsSL -o "$TMP/tools/deploy.sh" "https://raw.githubusercontent.com/$REPO/main/picocam/tools/deploy.sh"
	RC=0
	bash "$TMP/tools/deploy.sh" -b "$BOARD" </dev/tty || RC=$?
	if [ $RC = 3 ]; then
		echo
		echo "     This board has little room: installing the small package (no demo AI models). Same password again."
		RC=0
		bash "$TMP/tools/deploy.sh" -b "$BOARD" --lite </dev/tty || RC=$?
	fi
	[ $RC = 0 ] || { echo "Not installed. The message above says why; run the same line again when it is fixed."; exit $RC; }

	# ---- 3. first start
	echo
	echo "3/3  Waiting for the camera to start (up to two minutes)..."
	for _ in $(seq 40); do
		for P in "" :8080; do
			if curl -s -o /dev/null --max-time 2 "http://$BOARD$P/"; then
				echo "     Ready: open http://$BOARD$P/ and choose your admin password."
				command -v xdg-open >/dev/null 2>&1 && [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ] && xdg-open "http://$BOARD$P/" >/dev/null 2>&1 &
				exit 0
			fi
		done
		sleep 2
	done
	echo "     It is taking longer than usual. Open http://$BOARD/ in a minute."
	echo "     Still nothing? https://github.com/$REPO/blob/main/docs/TROUBLESHOOTING.md"
}
main "$@"
