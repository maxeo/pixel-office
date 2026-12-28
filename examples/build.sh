#!/usr/bin/env bash
# Runs Gradle and writes down how it is going, so that the office can show it. See docs/data.md for the files.
# Use it from the folder of the project, in Git Bash:  bash /path/to/build.sh assembleDebug testDebugUnitTest
# BUILDS is the folder named "builds" in settings.json, SLOTS the names of the "slots" of this PC.
set -u
builds=${BUILDS:-$HOME/pixel-office-builds}
read -ra slots <<< "${SLOTS:-slot1 slot2}"
copy=$(basename "$PWD")
mkdir -p "$builds"/{locks,queue,status}
ticket='' slot='' mine='' started=0 done=0 total=0 task='' testing=false passed=0 failed=0 names='' result=aborted

now() { local t=${EPOCHREALTIME/[.,]/}; echo $((t / 1000)); }
# A lock is a folder with the process that holds it; one left by a dead process does not count.
take() {
  local dir=$builds/locks/$1 pid=''
  if [ -d "$dir" ]; then
    read -r pid 2> /dev/null < "$dir/pid"
    [ -n "$pid" ] && ! kill -0 "$pid" 2> /dev/null && rm -rf "$dir"
  fi
  mkdir "$dir" 2> /dev/null && echo $$ > "$dir/pid"
}
save() {
  printf '{"started":%s,"updated":%s,"tasksDone":%s,"tasksTotal":%s,"task":"%s","testing":%s,"testsDone":%s,"testsFailed":%s,"failed":[%s],"result":%s}\n' \
    "$started" "$(now)" "$done" "$total" "$task" "$testing" $((passed + failed)) "$failed" "$names" "$1" > "$builds/status/$copy.$$"
  mv -f "$builds/status/$copy.$$" "$builds/status/$copy"
}
# The result goes first, then the locks: the office reads it when the slot becomes free.
finish() {
  [ "$started" != 0 ] && save "\"$result\""
  [ -n "$ticket" ] && rm -f "$ticket"
  [ -n "$slot" ] && rm -rf "$builds/locks/$slot"
  [ -n "$mine" ] && rm -rf "$builds/locks/copy-$copy"
}
trap finish EXIT
trap 'exit 130' INT TERM

# One build at a time in the same folder, then first come, first served.
until take "copy-$copy"; do sleep 2; done
mine=1
ticket=$builds/queue/$(date +%s%N)-$$
: > "$ticket"
while [ -z "$slot" ]; do
  for first in "$builds"/queue/*; do
    kill -0 "${first##*-}" 2> /dev/null && break
    rm -f "$first"
  done
  if [ "$first" = "$ticket" ]; then
    for s in "${slots[@]}"; do take "$s" && slot=$s && break; done
  fi
  [ -n "$slot" ] || sleep 2
done
rm -f "$ticket"; ticket=''
started=$(now)
save null

# A dry run lists the steps without doing them: that is the total.
total=$(./gradlew --console=plain --dry-run "$@" 2> /dev/null < /dev/null | grep -c '^:.* SKIPPED')
code=1 saved=-1
while IFS= read -r line; do
  if [[ $line =~ ^@@exit\ ([0-9]+)$ ]]; then code=${BASH_REMATCH[1]}; continue; fi
  printf '%s\n' "$line"
  if [[ $line =~ ^\>\ Task\ :([A-Za-z0-9_.:-]+) ]]; then
    task=${BASH_REMATCH[1]##*:}; done=$((done + 1)); testing=false
    [[ $task =~ ^(test|connected).*Test$ ]] && testing=true
    ((done > total)) && total=$done
  # Single tests show up only if the project logs them (testLogging { events "passed", "failed" }).
  elif [[ $line =~ ^[A-Za-z0-9_.]+\ \>\ (.+)\ (PASSED|FAILED)$ ]]; then
    if [ "${BASH_REMATCH[2]}" = PASSED ]; then passed=$((passed + 1)); else
      failed=$((failed + 1)); name=${BASH_REMATCH[1]//[^A-Za-z0-9_ .()-]/}
      ((failed <= 5)) && names+="${names:+,}\"$name\""
    fi
  fi
  # Once a second is enough.
  if [ "$SECONDS" != "$saved" ]; then saved=$SECONDS; save null; fi
done < <(./gradlew --console=plain "$@" 2>&1 < /dev/null; echo "@@exit $?")
if [ "$code" = 0 ]; then result=ok; else result=failed; fi
exit "$code"
