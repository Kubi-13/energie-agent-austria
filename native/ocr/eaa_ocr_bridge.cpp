// Energie Agent Austria - fixed raw-pixel native OCR bridge, MIT.
// Built from the pinned sources and patches in sources.lock.json.
#include <tesseract/baseapi.h>
#include <tesseract/ocrclass.h>
#include <leptonica/allheaders.h>
#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <memory>
#include <string>
#include <vector>
#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#include <emscripten/heap.h>
#define EAA_EXPORT EMSCRIPTEN_KEEPALIVE
#else
#define EAA_EXPORT
#endif

namespace {
constexpr std::uint32_t kModelBytes = 2070514;
constexpr std::uint32_t kMaxPixels = 4000000;
constexpr std::uint32_t kMaxSide = 3200;
constexpr std::size_t kMaxUtf8Bytes = 240000;
std::unique_ptr<tesseract::TessBaseAPI> api;
std::vector<char> model;
std::string text;
std::string lept_version;
int confidence = -1;
struct LeptDeleter {
  void operator()(char *value) const noexcept { LEPT_FREE(value); }
};

bool valid_range(const void *p, std::size_t n) {
  if (!p || n == 0) return false;
#ifdef __EMSCRIPTEN__
  const auto start = reinterpret_cast<std::uintptr_t>(p);
  const std::size_t heap = emscripten_get_heap_size();
  return start <= heap && n <= heap - start;
#else
  // Host syntax/unit probes are not proofs of native pointer validity.
  return true;
#endif
}
void clear_text() {
  std::fill(text.begin(), text.end(), '\0');
  text.clear(); confidence = -1;
}
void reset() {
  api.reset();
  std::fill(model.begin(), model.end(), '\0'); model.clear();
  clear_text();
}
bool reject_file(const char *, std::vector<char> *) { return false; }
}

extern "C" {
EAA_EXPORT const char *eaa_version() { return tesseract::TessBaseAPI::Version(); }
EAA_EXPORT const char *eaa_leptonica_version() {
  try {
    std::unique_ptr<char, LeptDeleter> value(getLeptonicaVersion());
    if (!value) return "";
    lept_version.assign(value.get());
    return lept_version.c_str();
  } catch (...) { return ""; }
}
EAA_EXPORT void eaa_destroy() { reset(); }

// The worker must first verify the fixed model's SHA256. Native code repeats
// byte-length/range checks and offers no language/path/configuration argument.
EAA_EXPORT int eaa_init(const std::uint8_t *data, std::uint32_t length) {
  reset();
  if (length != kModelBytes || !valid_range(data, length)) return -1;
  try {
    model.assign(reinterpret_cast<const char *>(data),
                 reinterpret_cast<const char *>(data) + length);
    api = std::make_unique<tesseract::TessBaseAPI>();
    const int status = api->Init(model.data(), static_cast<int>(model.size()),
        "deu", tesseract::OEM_LSTM_ONLY, nullptr, 0, nullptr, nullptr,
        true, reject_file);
    if (status != 0) { reset(); return -2; }
    // Fixed settings only. Caller-supplied Tesseract configuration is absent.
    api->SetVariable("tessedit_write_images", "0");
    return 0;
  } catch (...) { reset(); return -3; }
}

EAA_EXPORT int eaa_recognize_rgba(const std::uint8_t *pixels,
    std::uint32_t bytes, std::uint32_t width, std::uint32_t height) {
  clear_text();
  if (!api) return -1;
  if (width == 0 || height == 0 || width > kMaxSide || height > kMaxSide ||
      width > kMaxPixels / height || bytes != width * height * 4 ||
      !valid_range(pixels, bytes)) return -2;
  try {
    api->SetImage(pixels, static_cast<int>(width), static_cast<int>(height),
                  4, static_cast<int>(width * 4));
    api->SetPageSegMode(tesseract::PSM_AUTO);
    api->SetSourceResolution(300);
    tesseract::ETEXT_DESC monitor;
    // Cooperative word-recognition limit only. Layout/other native paths still
    // require the outer worker watchdog/termination; this is not a hard SLA.
    monitor.set_deadline_msecs(60000);
    if (api->Recognize(&monitor) != 0) { reset(); return -3; }
    std::unique_ptr<char[]> value(api->GetUTF8Text());
    if (!value) { reset(); return -4; }
    std::size_t size = 0;
    while (size <= kMaxUtf8Bytes && value[size] != '\0') ++size;
    if (size > kMaxUtf8Bytes) { reset(); return -4; }
    text.assign(value.get(), size);
    confidence = std::clamp(api->MeanTextConf(), 0, 100);
    api->Clear();
    return 0;
  } catch (...) { reset(); return -5; }
}
EAA_EXPORT const char *eaa_text_ptr() { return text.c_str(); }
EAA_EXPORT std::uint32_t eaa_text_length() {
  return static_cast<std::uint32_t>(text.size());
}
EAA_EXPORT int eaa_confidence() { return confidence; }
}
