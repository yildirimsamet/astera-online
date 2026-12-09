"""Run the pipeline's tests inside Blender:

    ~/Desktop/Blender-5.2.2/blender --background --factory-startup --python-exit-code 1 \
        --python assets/pipeline/tests/run.py [-- <test name filter>]
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
suite = unittest.defaultTestLoader.discover(HERE, pattern="test_*.py")
if argv:
    wanted = argv[0]
    def only(s):
        for t in s:
            if isinstance(t, unittest.TestSuite):
                yield from only(t)
            elif wanted in t.id():
                yield t
    suite = unittest.TestSuite(list(only(suite)))
result = unittest.TextTestRunner(verbosity=1).run(suite)
sys.exit(0 if result.wasSuccessful() else 1)
