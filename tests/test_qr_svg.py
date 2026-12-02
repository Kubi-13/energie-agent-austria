"""Fixed QR version/capacity, error-correction algebra and safe SVG output."""
import unittest
from xml.etree import ElementTree

from qr_svg import ECC_WORDS, MAX_BYTES, SIZE, _words, qr_matrix, qr_svg


class QRTest(unittest.TestCase):
    def test_capacity_is_exact_and_bad_input_fails_without_truncation(self):
        self.assertEqual(len(_words("a" * MAX_BYTES)), 134)
        for bad in ("", "a" * (MAX_BYTES + 1), "ö", "a\nb", None, b"link"):
            with self.assertRaises(ValueError):
                qr_svg(bad)

    def test_error_correction_has_zero_syndromes(self):
        # Independently build GF exponent/log tables, then evaluate the whole
        # encoded polynomial at each of its 26 error-correction roots.
        exponent = [1]
        for _ in range(254):
            value = exponent[-1] << 1
            exponent.append(value ^ (0x11D if value & 256 else 0))
        logarithm = {value: index for index, value in enumerate(exponent)}
        for value in ("https://station.local/#koppeln=0123456789ABCDEF0123456789ABCDEF", "a" * MAX_BYTES):
            words = _words(value)
            for root in range(ECC_WORDS):
                result = 0
                for coefficient in words:
                    result = (exponent[(logarithm[result] + root) % 255] if result else 0) ^ coefficient
                self.assertEqual(result, 0)

    def test_finder_and_alignment_patterns_are_fixed(self):
        matrix = qr_matrix("https://station.local/#koppeln=0123456789ABCDEF0123456789ABCDEF")
        self.assertEqual(len(matrix), SIZE)
        self.assertTrue(all(len(row) == SIZE for row in matrix))
        self.assertEqual(matrix[0][:8], [True] * 7 + [False])
        self.assertEqual(matrix[1][:8], [True, False, False, False, False, False, True, False])
        self.assertEqual(matrix[3][:8], [True, False, True, True, True, False, True, False])
        self.assertEqual([row[28:33] for row in matrix[28:33]], [
            [True] * 5,
            [True, False, False, False, True],
            [True, False, True, False, True],
            [True, False, False, False, True],
            [True] * 5,
        ])

    def test_svg_has_four_module_quiet_zone_and_no_input_markup(self):
        text = '<script>alert("private")</script>'
        rendered = qr_svg(text)
        self.assertNotIn(text, rendered)
        self.assertNotIn("private", rendered)
        root = ElementTree.fromstring(rendered)
        self.assertEqual(root.attrib["viewBox"], "0 0 45 45")
        self.assertEqual([child.tag.split("}")[-1] for child in root], ["rect", "path"])
        self.assertEqual(root[0].attrib, {"width": "45", "height": "45", "fill": "white"})
        import re
        coordinates = re.findall(r"M(\d+),(\d+)h1v1h-1z", root[1].attrib["d"])
        self.assertTrue(coordinates)
        self.assertTrue(all(4 <= int(x) <= 40 and 4 <= int(y) <= 40 for x, y in coordinates))


if __name__ == "__main__":
    unittest.main()
