"""Small local QR encoder for short pairing links (version 5, correction L).

No input text is inserted in SVG markup. The fixed version supports up to 106
printable ASCII bytes. QR Model 2 uses 37 x 37 modules here, one block of 108
data and 26 Reed-Solomon codewords, and a four-module quiet zone.
"""
from __future__ import annotations

SIZE = 37
MAX_BYTES = 106
DATA_WORDS = 108
ECC_WORDS = 26
QUIET_ZONE = 4


def _multiply(left: int, right: int) -> int:
    result = 0
    while right:
        if right & 1:
            result ^= left
        right >>= 1
        left <<= 1
        if left & 256:
            left ^= 0x11D
    return result


def _correction(data: list[int]) -> list[int]:
    # Polynomial coefficients are most significant first. Successive roots
    # are powers of 2 in GF(256), using primitive polynomial x^8+x^4+x^3+x^2+1.
    generator = [1]
    root = 1
    for _ in range(ECC_WORDS):
        product = [0] * (len(generator) + 1)
        for i, coefficient in enumerate(generator):
            product[i] ^= coefficient
            product[i + 1] ^= _multiply(coefficient, root)
        generator = product
        root = _multiply(root, 2)
    remainder = [0] * ECC_WORDS
    for word in data:
        factor = word ^ remainder[0]
        remainder = remainder[1:] + [0]
        for i, coefficient in enumerate(generator[1:]):
            remainder[i] ^= _multiply(coefficient, factor)
    return remainder


def _words(text: str) -> list[int]:
    if not isinstance(text, str) or not text or len(text) > MAX_BYTES:
        raise ValueError(f"Der QR-Link muss 1 bis {MAX_BYTES} ASCII-Zeichen lang sein. Bitte eine kürzere Stationsadresse verwenden.")
    if any(not 32 <= ord(character) <= 126 for character in text):
        raise ValueError("Der QR-Link darf nur druckbare ASCII-Zeichen enthalten.")
    bits = "0100" + f"{len(text):08b}" + "".join(f"{ord(character):08b}" for character in text)
    bits += "0" * min(4, DATA_WORDS * 8 - len(bits))
    bits += "0" * (-len(bits) % 8)
    data = [int(bits[i:i + 8], 2) for i in range(0, len(bits), 8)]
    pad = (0xEC, 0x11)
    i = 0
    while len(data) < DATA_WORDS:
        data.append(pad[i % 2])
        i += 1
    return data + _correction(data)


def _mask(number: int, x: int, y: int) -> bool:
    if number == 0:
        return (x + y) % 2 == 0
    if number == 1:
        return y % 2 == 0
    if number == 2:
        return x % 3 == 0
    if number == 3:
        return (x + y) % 3 == 0
    if number == 4:
        return (y // 2 + x // 3) % 2 == 0
    if number == 5:
        return x * y % 2 + x * y % 3 == 0
    if number == 6:
        return (x * y % 2 + x * y % 3) % 2 == 0
    return ((x + y) % 2 + x * y % 3) % 2 == 0


def _score(matrix: list[list[bool]]) -> int:
    score = 0
    lines = matrix + [list(column) for column in zip(*matrix)]
    for line in lines:
        run = 1
        for i in range(1, SIZE):
            if line[i] == line[i - 1]:
                run += 1
                if run == 5:
                    score += 3
                elif run > 5:
                    score += 1
            else:
                run = 1
        binary = "".join("1" if value else "0" for value in line)
        for i in range(SIZE - 10):
            if binary[i:i + 11] in ("10111010000", "00001011101"):
                score += 40
    for y in range(SIZE - 1):
        for x in range(SIZE - 1):
            if matrix[y][x] == matrix[y][x + 1] == matrix[y + 1][x] == matrix[y + 1][x + 1]:
                score += 3
    dark = sum(sum(row) for row in matrix)
    score += (abs(dark * 20 - SIZE * SIZE * 10) // (SIZE * SIZE)) * 10
    return score


def qr_matrix(text: str) -> list[list[bool]]:
    """Return 37 rows of 37 booleans; True is a dark module."""
    words = _words(text)
    matrix = [[False] * SIZE for _ in range(SIZE)]
    reserved = [[False] * SIZE for _ in range(SIZE)]

    def function(x: int, y: int, dark: bool):
        matrix[y][x] = bool(dark)
        reserved[y][x] = True

    for center_x, center_y in ((3, 3), (SIZE - 4, 3), (3, SIZE - 4)):
        for dy in range(-4, 5):
            for dx in range(-4, 5):
                x, y = center_x + dx, center_y + dy
                if 0 <= x < SIZE and 0 <= y < SIZE:
                    function(x, y, max(abs(dx), abs(dy)) not in (2, 4))
    for i in range(8, SIZE - 8):
        function(6, i, i % 2 == 0)
        function(i, 6, i % 2 == 0)
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            function(30 + dx, 30 + dy, max(abs(dx), abs(dy)) != 1)

    def format_bits(mask: int):
        value = (1 << 3) | mask  # L is format level 01.
        remainder = value << 10
        for shift in range(14, 9, -1):
            if remainder & (1 << shift):
                remainder ^= 0x537 << (shift - 10)
        encoded = ((value << 10) | remainder) ^ 0x5412

        def bit(i: int) -> bool:
            return bool(encoded & (1 << i))

        for i in range(6):
            function(8, i, bit(i))
        function(8, 7, bit(6))
        function(8, 8, bit(7))
        function(7, 8, bit(8))
        for i in range(9, 15):
            function(14 - i, 8, bit(i))
        for i in range(8):
            function(SIZE - 1 - i, 8, bit(i))
        for i in range(8, 15):
            function(8, SIZE - 15 + i, bit(i))
        function(8, SIZE - 8, True)

    format_bits(0)  # Reserve both copies before placing data.
    bits = [bool(word & (1 << bit)) for word in words for bit in range(7, -1, -1)]
    bits.extend([False] * 7)  # Version 5 remainder bits.
    index = 0
    right, upward = SIZE - 1, True
    while right >= 1:
        if right == 6:
            right -= 1
        for y in (range(SIZE - 1, -1, -1) if upward else range(SIZE)):
            for x in (right, right - 1):
                if not reserved[y][x]:
                    matrix[y][x] = bits[index]
                    index += 1
        upward = not upward
        right -= 2
    if index != len(bits):
        raise AssertionError("QR-Datenfläche stimmt nicht mit Version 5 überein.")

    best = None
    best_score = None
    unmasked = [row[:] for row in matrix]
    for mask in range(8):
        for y in range(SIZE):
            for x in range(SIZE):
                if not reserved[y][x]:
                    matrix[y][x] = unmasked[y][x] ^ _mask(mask, x, y)
        format_bits(mask)
        score = _score(matrix)
        if best_score is None or score < best_score:
            best, best_score = [row[:] for row in matrix], score
    return best


def qr_svg(text: str) -> str:
    """Encode a printable ASCII string as standalone, script-free SVG."""
    matrix = qr_matrix(text)
    edge = SIZE + QUIET_ZONE * 2
    paths = "".join(f"M{x + QUIET_ZONE},{y + QUIET_ZONE}h1v1h-1z"
                    for y, row in enumerate(matrix) for x, dark in enumerate(row) if dark)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" '
            f'viewBox="0 0 {edge} {edge}" role="img" aria-label="QR-Code zum Verbinden" '
            f'shape-rendering="crispEdges"><rect width="{edge}" height="{edge}" fill="white"/>'
            f'<path d="{paths}" fill="black"/></svg>')
