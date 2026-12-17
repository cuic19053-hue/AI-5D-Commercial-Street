import Foundation
import PDFKit
import Vision
import ImageIO

func read(_ image: CGImage) throws -> String {
    let recognition = VNRecognizeTextRequest()
    recognition.recognitionLevel = .accurate
    recognition.recognitionLanguages = ["zh-Hans", "en-US"]
    recognition.usesLanguageCorrection = false
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([recognition])
    return (recognition.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
}

let data = FileHandle.standardInput.readDataToEndOfFile()
let pages: [String]
if data.starts(with: Data("%PDF".utf8)) {
    guard let pdf = PDFDocument(data: data), !pdf.isLocked, (1...12).contains(pdf.pageCount) else { exit(1) }
    pages = try (0..<pdf.pageCount).map { i in
        try autoreleasepool {
            guard let page = pdf.page(at: i) else { exit(1) }
            if let text = page.string, text.trimmingCharacters(in: .whitespacesAndNewlines).count > 16 { return text }
            let size = page.bounds(for: .mediaBox).size
            guard size.width > 0, size.height > 0 else { exit(1) }
            let scale = 2200 / max(size.width, size.height)
            let thumb = page.thumbnail(of: NSSize(width: size.width * scale, height: size.height * scale), for: .mediaBox)
            guard let image = thumb.cgImage(forProposedRect: nil, context: nil, hints: nil) else { exit(1) }
            let result = try read(image)
            return result.isEmpty ? (page.string ?? "") : result
        }
    }
} else {
    let opts = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 2400,
                kCGImageSourceCreateThumbnailWithTransform: true] as CFDictionary
    guard let src = CGImageSourceCreateWithData(data as CFData, nil),
          let img = CGImageSourceCreateThumbnailAtIndex(src, 0, opts) else { exit(1) }
    pages = [try read(img)]
}
print(pages.joined(separator: "\n"))
