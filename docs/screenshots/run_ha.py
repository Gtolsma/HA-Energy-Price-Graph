"""Start Home Assistant with the clock at a fixed moment (used by make.py)."""

from datetime import datetime
import sys

from homeassistant.__main__ import main
import time_machine

if __name__ == "__main__":
    moment = datetime.fromisoformat(sys.argv.pop(1))
    time_machine.travel(moment, tick=True).start()
    sys.exit(main())
