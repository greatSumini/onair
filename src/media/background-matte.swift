// 합치기로 만든 cam.mp4에서 사람만 남기고 배경을 흐리거나(blur) 단색으로 바꾼(hide) 사본을 만든다. 원본은 건드리지 않는다.
// macOS Vision 인물 분리(VNGeneratePersonSegmentationRequest, balanced) + Core Image 합성 + 하드웨어 H.264 인코딩.
// 빌드: swiftc -O -o onair-matte background-matte.swift   (src/media/background.ts가 처음 쓸 때 빌드해 둔다)
// 사용: onair-matte <입력.mp4> <출력.mp4> <blur|hide> <비트레이트bps>
// 진행: 표준 출력에 `progress <처리한 프레임> <전체 프레임>`을 1초마다 쓴다. 끝나면 표준 오류에 프레임당 시간을 한 줄 쓴다.
import AVFoundation
import CoreImage
import CoreImage.CIFilterBuiltins
import Foundation
import Vision

func fail(_ message: String) -> Never {
  FileHandle.standardError.write("onair-matte: \(message)\n".data(using: .utf8)!)
  exit(1)
}

/// 인물 마스크를 몇 프레임마다 새로 구할지. 30fps에서 2면 초당 15번이다.
/// M4 Pro 실측(1080p): 매 프레임 0.85배속 → 2프레임마다 0.55배속, 말하는 사람 정도의 움직임에서는 경계 차이가 눈에 안 띈다
let maskEvery = 2

let args = CommandLine.arguments
guard args.count == 5, args[3] == "blur" || args[3] == "hide", let bitrate = Int(args[4]) else {
  fail("사용: onair-matte <입력.mp4> <출력.mp4> <blur|hide> <비트레이트bps>")
}
let inputURL = URL(fileURLWithPath: args[1])
let outputURL = URL(fileURLWithPath: args[2])
let mode = args[3]
try? FileManager.default.removeItem(at: outputURL)

let asset = AVURLAsset(url: inputURL)
let loaded = DispatchSemaphore(value: 0)
var videoTrack: AVAssetTrack?
var totalFrames = 0
Task {
  do {
    if let track = try await asset.loadTracks(withMediaType: .video).first {
      let (range, fps) = try await track.load(.timeRange, .nominalFrameRate)
      videoTrack = track
      totalFrames = Int((range.duration.seconds * Double(fps)).rounded())
    }
  } catch {
    fail("입력을 읽지 못했습니다: \(error.localizedDescription)")
  }
  loaded.signal()
}
loaded.wait()
guard let track = videoTrack else { fail("영상 트랙이 없습니다") }

let reader: AVAssetReader
do { reader = try AVAssetReader(asset: asset) } catch { fail("reader: \(error.localizedDescription)") }
let readerOutput = AVAssetReaderTrackOutput(
  track: track,
  outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
)
readerOutput.alwaysCopiesSampleData = false
reader.add(readerOutput)
guard reader.startReading() else { fail("읽기 시작 실패: \(reader.error?.localizedDescription ?? "")") }

// 크기는 첫 프레임에서 잰다(트랙 naturalSize는 인코더의 자르기 정보 때문에 1919처럼 어긋날 수 있다)
guard let first = readerOutput.copyNextSampleBuffer(), let firstFrame = CMSampleBufferGetImageBuffer(first) else {
  fail("프레임이 없습니다")
}
let width = CVPixelBufferGetWidth(firstFrame)
let height = CVPixelBufferGetHeight(firstFrame)
let extent = CGRect(x: 0, y: 0, width: width, height: height)

let writer: AVAssetWriter
do { writer = try AVAssetWriter(outputURL: outputURL, fileType: .mp4) } catch { fail("writer: \(error.localizedDescription)") }
let writerInput = AVAssetWriterInput(
  mediaType: .video,
  outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: width,
    AVVideoHeightKey: height,
    AVVideoCompressionPropertiesKey: [
      AVVideoAverageBitRateKey: bitrate,
      AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    ],
  ]
)
writerInput.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(
  assetWriterInput: writerInput,
  sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: width,
    kCVPixelBufferHeightKey as String: height,
    kCVPixelBufferIOSurfacePropertiesKey as String: [:],
  ]
)
writer.add(writerInput)
guard writer.startWriting() else { fail("쓰기 시작 실패: \(writer.error?.localizedDescription ?? "")") }
writer.startSession(atSourceTime: CMSampleBufferGetPresentationTimeStamp(first))

let context = CIContext(options: [.cacheIntermediates: false])
// 통화 화면의 '배경 없애기'와 같은 단색(#26262C), 통화와 비슷한 세기의 흐림(1080p 기준)
let plain = CIImage(color: CIColor(red: 0x26 / 255.0, green: 0x26 / 255.0, blue: 0x2C / 255.0)).cropped(to: extent)
let blurSigma = 18.0 * Double(height) / 1080.0

// 같은 요청 객체를 이어 쓰면 Vision이 앞 프레임을 참고해 경계가 덜 떨린다
let request = VNGeneratePersonSegmentationRequest()
request.qualityLevel = .balanced
request.outputPixelFormat = kCVPixelFormatType_OneComponent8
let sequence = VNSequenceRequestHandler()

/// 한 채널 8비트 마스크 버퍼를 새 버퍼로 복사한다
func copyMask(_ src: CVPixelBuffer) -> CVPixelBuffer {
  let w = CVPixelBufferGetWidth(src), h = CVPixelBufferGetHeight(src)
  var dst: CVPixelBuffer?
  CVPixelBufferCreate(nil, w, h, CVPixelBufferGetPixelFormatType(src), nil, &dst)
  guard let copy = dst else { fail("마스크 버퍼를 만들지 못했습니다") }
  CVPixelBufferLockBaseAddress(src, .readOnly)
  CVPixelBufferLockBaseAddress(copy, [])
  let srcRow = CVPixelBufferGetBytesPerRow(src), dstRow = CVPixelBufferGetBytesPerRow(copy)
  if let s = CVPixelBufferGetBaseAddress(src), let d = CVPixelBufferGetBaseAddress(copy) {
    for y in 0..<h { memcpy(d + y * dstRow, s + y * srcRow, min(srcRow, dstRow)) }
  }
  CVPixelBufferUnlockBaseAddress(copy, [])
  CVPixelBufferUnlockBaseAddress(src, .readOnly)
  return copy
}

var mask: CIImage?
var done = 0
var lastReport = Date.distantPast
let started = Date()

func process(_ sample: CMSampleBuffer) {
  guard let frame = CMSampleBufferGetImageBuffer(sample) else { return }
  let source = CIImage(cvPixelBuffer: frame)
  if done % maskEvery == 0 || mask == nil {
    // 분리에 실패한 프레임은 앞 마스크를 그대로 쓴다(앞 마스크도 없으면 원본 그대로 — 길이·싱크를 지킨다)
    if (try? sequence.perform([request], on: frame)) != nil, let buffer = request.results?.first?.pixelBuffer {
      // Vision이 다음 요청에서 버퍼를 다시 쓸 수 있어, 다음 프레임에도 쓸 작은 마스크는 복사해 둔다
      let raw = CIImage(cvPixelBuffer: copyMask(buffer))
      mask = raw.transformed(by: CGAffineTransform(scaleX: CGFloat(width) / raw.extent.width, y: CGFloat(height) / raw.extent.height))
    }
  }
  var composed = source
  if let mask {
    let blend = CIFilter.blendWithMask()
    blend.inputImage = source
    blend.backgroundImage = mode == "blur"
      ? source.clampedToExtent().applyingGaussianBlur(sigma: blurSigma).cropped(to: extent)
      : plain
    blend.maskImage = mask
    composed = blend.outputImage?.cropped(to: extent) ?? source
  }

  while !writerInput.isReadyForMoreMediaData { usleep(500) }
  guard let pool = adaptor.pixelBufferPool else { fail("픽셀 버퍼 풀이 없습니다: \(writer.error?.localizedDescription ?? "")") }
  var out: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, pool, &out)
  guard let outBuffer = out else { fail("픽셀 버퍼를 만들지 못했습니다") }
  context.render(composed, to: outBuffer, bounds: extent, colorSpace: CGColorSpaceCreateDeviceRGB())
  if !adaptor.append(outBuffer, withPresentationTime: CMSampleBufferGetPresentationTimeStamp(sample)) {
    fail("프레임 쓰기 실패: \(writer.error?.localizedDescription ?? "")")
  }
  done += 1
  if Date().timeIntervalSince(lastReport) >= 1 {
    lastReport = Date()
    print("progress \(done) \(max(totalFrames, done))")
    fflush(stdout)
  }
}

process(first)
while let sample = readerOutput.copyNextSampleBuffer() { autoreleasepool { process(sample) } }

if reader.status == .failed { fail("읽기 실패: \(reader.error?.localizedDescription ?? "")") }
writerInput.markAsFinished()
let finished = DispatchSemaphore(value: 0)
writer.finishWriting { finished.signal() }
finished.wait()
if writer.status != .completed { fail("마무리 실패: \(writer.error?.localizedDescription ?? "")") }
print("progress \(done) \(done)")
let elapsed = Date().timeIntervalSince(started)
FileHandle.standardError.write(
  "onair-matte: \(width)x\(height) \(done)프레임, \(String(format: "%.1f", elapsed))초 (프레임당 \(String(format: "%.1f", elapsed * 1000 / Double(max(done, 1))))ms)\n".data(using: .utf8)!
)
