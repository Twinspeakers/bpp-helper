import { useEffect, useRef, useState } from 'react'
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { type Mesh } from '@babylonjs/core/Meshes/mesh'
import { CreateText, type IFontData } from '@babylonjs/core/Meshes/Builders/textBuilder'
import earcut from 'earcut'
import helvetikerBoldRaw from 'three/examples/fonts/helvetiker_bold.typeface.json?raw'
import '@babylonjs/core/Shaders/default.vertex'
import '@babylonjs/core/Shaders/default.fragment'

const WORDMARK_FONT = JSON.parse(helvetikerBoldRaw) as IFontData
const PRIMARY_GREEN = '#206d37'
const TARGET_FILL_RATIO = 0.8
const CAMERA_PADDING = 1.04
const LOGO_SIZE_MULTIPLIER = 1.5
const BOB_OFFSET_PADDING = 0.06
const FRONT_DWELL_SPIN_SPEED = 0.22
const BACK_SWEEP_SPIN_SPEED = 6.4
const SPIN_BIAS_POWER = 1.65
const FRONT_BIAS_OFFSET = 0
const PAW_TICK_MS = 620
const PAW_IMPRINT_LIFETIME_MS = PAW_TICK_MS * 2
const MAX_IMPRINTS = 56
const PAW_IMPRINT_SCALE = 2.78
const PAW_WIDTH_SCALE = 0.9
const PAW_STATIC_SCALE = 3.4
const PAW_SHAPE_WIDTH_UNITS = 7.14
const PAW_SHAPE_HEIGHT_UNITS = 5.75
const PAW_BUFFER_UNITS = 0.9
const PAW_PLACEMENT_RETRIES = 8

type DogId = 'dogA' | 'dogB'

type PawPoint = {
  x: number
  y: number
}

type RouteData = {
  points: PawPoint[]
  segmentLengths: number[]
  totalLength: number
}

type RouteSample = {
  position: PawPoint
  tangent: PawPoint
}

type DogRuntime = {
  id: DogId
  route: RouteData
  distance: number
  speed: number
  targetSpeed: number
  speedShiftCooldown: number
  stepCooldown: number
  stride: number
  pawSpread: number
  pawPhase: 0 | 1
  baseSpeed: number
}

type PawImprint = {
  id: number
  dogId: DogId
  x: number
  y: number
  createdAt: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function isPawPlacementClear(
  x: number,
  y: number,
  existingImprints: PawImprint[],
  minCenterDistanceX: number,
  minCenterDistanceY: number,
): boolean {
  const inverseX = 1 / Math.max(0.001, minCenterDistanceX)
  const inverseY = 1 / Math.max(0.001, minCenterDistanceY)

  for (const imprint of existingImprints) {
    const normalizedX = Math.abs(x - imprint.x) * inverseX
    const normalizedY = Math.abs(y - imprint.y) * inverseY
    if (normalizedX * normalizedX + normalizedY * normalizedY < 1) {
      return false
    }
  }

  return true
}

function compileRoute(points: PawPoint[]): RouteData {
  const segmentLengths: number[] = []
  let totalLength = 0

  for (let index = 0; index < points.length; index += 1) {
    const current = points[index]
    const next = points[(index + 1) % points.length]
    const length = Math.hypot(next.x - current.x, next.y - current.y)
    segmentLengths.push(length)
    totalLength += length
  }

  return {
    points,
    segmentLengths,
    totalLength: Math.max(0.001, totalLength),
  }
}

function sampleRoute(route: RouteData, distance: number): RouteSample {
  let remaining = ((distance % route.totalLength) + route.totalLength) % route.totalLength

  for (let index = 0; index < route.points.length; index += 1) {
    const segmentLength = route.segmentLengths[index]
    const start = route.points[index]
    const end = route.points[(index + 1) % route.points.length]

    if (remaining <= segmentLength || index === route.points.length - 1) {
      const t = segmentLength > 0 ? remaining / segmentLength : 0
      const x = start.x + (end.x - start.x) * t
      const y = start.y + (end.y - start.y) * t

      const tangentLength = Math.hypot(end.x - start.x, end.y - start.y) || 1
      return {
        position: { x, y },
        tangent: {
          x: (end.x - start.x) / tangentLength,
          y: (end.y - start.y) / tangentLength,
        },
      }
    }

    remaining -= segmentLength
  }

  return {
    position: route.points[0],
    tangent: { x: 1, y: 0 },
  }
}

const DOG_A_ROUTE = compileRoute([
  { x: 11, y: 84 },
  { x: 27, y: 70 },
  { x: 16, y: 52 },
  { x: 31, y: 36 },
  { x: 14, y: 16 },
  { x: 33, y: 22 },
  { x: 22, y: 44 },
  { x: 12, y: 66 },
])

const DOG_B_ROUTE = compileRoute([
  { x: 91, y: 18 },
  { x: 73, y: 33 },
  { x: 86, y: 50 },
  { x: 68, y: 68 },
  { x: 84, y: 87 },
  { x: 66, y: 79 },
  { x: 77, y: 57 },
  { x: 89, y: 38 },
])

function getMeshSize(mesh: Mesh): { width: number; height: number } {
  const bounds = mesh.getBoundingInfo().boundingBox
  return {
    width: bounds.maximum.x - bounds.minimum.x,
    height: bounds.maximum.y - bounds.minimum.y,
  }
}

function getMaxDistanceFromTarget(meshes: Mesh[], target: Vector3): number {
  let maxDistance = 0

  for (const mesh of meshes) {
    mesh.computeWorldMatrix(true)
    const corners = mesh.getBoundingInfo().boundingBox.vectorsWorld
    for (const corner of corners) {
      maxDistance = Math.max(maxDistance, Vector3.Distance(target, corner))
    }
  }

  return maxDistance
}

function getFitRadius(engine: Engine, camera: ArcRotateCamera, objectRadius: number): number {
  const renderWidth = Math.max(1, engine.getRenderWidth())
  const renderHeight = Math.max(1, engine.getRenderHeight())
  const aspect = renderWidth / renderHeight
  const halfVerticalFov = camera.fov * 0.5
  const verticalTan = Math.tan(halfVerticalFov)
  const horizontalTan = verticalTan * aspect

  const fitHeight = objectRadius / (TARGET_FILL_RATIO * verticalTan)
  const fitWidth = objectRadius / (TARGET_FILL_RATIO * horizontalTan)

  return (Math.max(fitHeight, fitWidth) * CAMERA_PADDING) / LOGO_SIZE_MULTIPLIER
}

function PawPrintOverlay() {
  const overlayRef = useRef<SVGSVGElement | null>(null)
  const [imprints, setImprints] = useState<PawImprint[]>([])
  const [prefersReducedMotion] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [aspectCompensationX, setAspectCompensationX] = useState(1)
  const aspectCompensationXRef = useRef(1)
  const imprintsRef = useRef<PawImprint[]>([])
  const imprintIdRef = useRef(0)

  useEffect(() => {
    const overlay = overlayRef.current
    if (!overlay) return

    const updateAspectCompensation = () => {
      const width = overlay.clientWidth || 1
      const height = overlay.clientHeight || 1
      const compensation = clamp(height / width, 0.2, 1)
      aspectCompensationXRef.current = compensation
      setAspectCompensationX(compensation)
    }

    updateAspectCompensation()
    if (typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(updateAspectCompensation)
    observer.observe(overlay)

    return () => {
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (prefersReducedMotion) return

    let frameId = 0
    let previousTime = performance.now()

    const dogs: DogRuntime[] = [
      {
        id: 'dogA',
        route: DOG_A_ROUTE,
        distance: 4,
        speed: 12.8,
        targetSpeed: 12.8,
        speedShiftCooldown: 1.6,
        stepCooldown: 0.12,
        stride: 6.2,
        pawSpread: 5.6,
        pawPhase: 0,
        baseSpeed: 12.8,
      },
      {
        id: 'dogB',
        route: DOG_B_ROUTE,
        distance: DOG_B_ROUTE.totalLength * 0.41,
        speed: 12.2,
        targetSpeed: 12.2,
        speedShiftCooldown: 2.2,
        stepCooldown: 0.28,
        stride: 5.8,
        pawSpread: 5.1,
        pawPhase: 1,
        baseSpeed: 12.2,
      },
    ]

    const pushImprint = (imprint: PawImprint) => {
      imprintsRef.current = [...imprintsRef.current, imprint].slice(-MAX_IMPRINTS)
    }

    const spawnImprint = (dog: DogRuntime, nowMs: number) => {
      const sample = sampleRoute(dog.route, dog.distance)
      const perpendicular = { x: -sample.tangent.y, y: sample.tangent.x }
      const side = dog.pawPhase === 0 ? -1 : 1

      const dynamicScaleX = PAW_IMPRINT_SCALE * PAW_WIDTH_SCALE * aspectCompensationXRef.current
      const dynamicScaleY = PAW_IMPRINT_SCALE
      const minCenterDistanceX = PAW_SHAPE_WIDTH_UNITS * dynamicScaleX + PAW_BUFFER_UNITS
      const minCenterDistanceY = PAW_SHAPE_HEIGHT_UNITS * dynamicScaleY + PAW_BUFFER_UNITS

      for (let attempt = 0; attempt < PAW_PLACEMENT_RETRIES; attempt += 1) {
        const attemptWeight = attempt / Math.max(1, PAW_PLACEMENT_RETRIES - 1)
        const lateralOffset =
          dog.pawSpread * side * (0.86 + Math.random() * 0.36 + attemptWeight * 0.28)
        const forwardJitter = (Math.random() - 0.5) * (1.05 + attemptWeight * 1.35)

        const candidateX = clamp(
          sample.position.x + perpendicular.x * lateralOffset + sample.tangent.x * forwardJitter,
          2,
          98,
        )
        const candidateY = clamp(
          sample.position.y + perpendicular.y * lateralOffset + sample.tangent.y * forwardJitter,
          2,
          98,
        )

        if (
          isPawPlacementClear(
            candidateX,
            candidateY,
            imprintsRef.current,
            minCenterDistanceX,
            minCenterDistanceY,
          )
        ) {
          const imprint: PawImprint = {
            id: imprintIdRef.current,
            dogId: dog.id,
            x: candidateX,
            y: candidateY,
            createdAt: nowMs,
          }

          imprintIdRef.current += 1
          pushImprint(imprint)
          break
        }
      }

      dog.pawPhase = dog.pawPhase === 0 ? 1 : 0
    }

    const tick = (nowMs: number) => {
      const deltaSeconds = Math.min(0.05, (nowMs - previousTime) * 0.001)
      previousTime = nowMs
      let changed = false

      const cutoff = nowMs - PAW_IMPRINT_LIFETIME_MS
      if (imprintsRef.current.length > 0) {
        const filtered = imprintsRef.current.filter((imprint) => imprint.createdAt >= cutoff)
        if (filtered.length !== imprintsRef.current.length) {
          imprintsRef.current = filtered
          changed = true
        }
      }

      for (const dog of dogs) {
        dog.speedShiftCooldown -= deltaSeconds
        if (dog.speedShiftCooldown <= 0) {
          dog.targetSpeed = dog.baseSpeed * (0.9 + Math.random() * 0.25)
          dog.speedShiftCooldown = 1.8 + Math.random() * 2.4
        }

        dog.speed += (dog.targetSpeed - dog.speed) * Math.min(1, deltaSeconds * 1.7)
        dog.distance = (dog.distance + Math.max(0.1, dog.speed) * deltaSeconds) % dog.route.totalLength

        dog.stepCooldown -= deltaSeconds
        while (dog.stepCooldown <= 0) {
          spawnImprint(dog, nowMs)
          changed = true

          const strideLength = dog.stride * (0.86 + Math.random() * 0.38)
          const cadenceVariance = 0.84 + Math.random() * 0.46
          const interval = Math.max(
            0.14,
            (strideLength / Math.max(1.1, dog.speed)) * cadenceVariance,
          )
          dog.stepCooldown += interval
        }
      }

      if (changed) {
        setImprints([...imprintsRef.current])
      }

      frameId = window.requestAnimationFrame(tick)
    }

    frameId = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(frameId)
    }
  }, [prefersReducedMotion])

  const dynamicScaleX = PAW_IMPRINT_SCALE * PAW_WIDTH_SCALE * aspectCompensationX
  const dynamicScaleY = PAW_IMPRINT_SCALE
  const staticScaleX = PAW_STATIC_SCALE * PAW_WIDTH_SCALE * aspectCompensationX
  const staticScaleY = PAW_STATIC_SCALE

  return (
    <svg
      ref={overlayRef}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="paw-overlay pointer-events-none absolute inset-0 h-full w-full"
    >
      <defs>
        <g id="paw-print-shape">
          <ellipse cx="0" cy="1" rx="2.04" ry="1.58" />
          <circle cx="-2.75" cy="-1.35" r="0.82" />
          <circle cx="-1.0" cy="-2.35" r="0.82" />
          <circle cx="1.0" cy="-2.35" r="0.82" />
          <circle cx="2.75" cy="-1.35" r="0.82" />
        </g>
      </defs>

      {!prefersReducedMotion && (
        <g fill="#c1e803" fillOpacity="0.96">
          {imprints.map((imprint) => (
            <g
              key={imprint.id}
              className={`paw-imprint ${imprint.dogId}`}
              transform={`translate(${imprint.x} ${imprint.y}) scale(${dynamicScaleX} ${dynamicScaleY})`}
              style={{ animationDuration: `${PAW_IMPRINT_LIFETIME_MS}ms` }}
            >
              <use href="#paw-print-shape" />
            </g>
          ))}
        </g>
      )}

      {prefersReducedMotion && (
        <g className="static-paw" fill="#c1e803" fillOpacity="0.9">
          <g transform={`translate(19 74) scale(${staticScaleX} ${staticScaleY})`}>
            <use href="#paw-print-shape" />
          </g>
          <g transform={`translate(27 52) scale(${staticScaleX} ${staticScaleY})`}>
            <use href="#paw-print-shape" />
          </g>
          <g transform={`translate(82 25) scale(${staticScaleX} ${staticScaleY})`}>
            <use href="#paw-print-shape" />
          </g>
          <g transform={`translate(70 63) scale(${staticScaleX} ${staticScaleY})`}>
            <use href="#paw-print-shape" />
          </g>
        </g>
      )}
    </svg>
  )
}

function LogoScene() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const engine = new Engine(
      canvas,
      true,
      {
        preserveDrawingBuffer: true,
        stencil: true,
        antialias: true,
      },
      true,
    )

    const scene = new Scene(engine)
    scene.clearColor = new Color4(0, 0, 0, 0)

    const camera = new ArcRotateCamera(
      'logo-camera',
      -Math.PI / 2,
      Math.PI / 2.3,
      5.7,
      Vector3.Zero(),
      scene,
    )
    camera.useAutoRotationBehavior = false

    const mark = new TransformNode('mark', scene)
    mark.scaling.setAll(0.14)

    const wordmarkMaterial = new StandardMaterial('wordmark', scene)
    wordmarkMaterial.diffuseColor = Color3.FromHexString(PRIMARY_GREEN)
    wordmarkMaterial.emissiveColor = Color3.FromHexString(PRIMARY_GREEN)
    wordmarkMaterial.specularColor = Color3.Black()
    wordmarkMaterial.specularPower = 0
    wordmarkMaterial.disableLighting = true

    const textOptions = {
      size: 8,
      resolution: 48,
      depth: 1.2,
    }

    const topLine = CreateText(
      'wordmark-top',
      'BUDGET',
      WORDMARK_FONT,
      textOptions,
      scene,
      earcut,
    )
    const bottomLine = CreateText(
      'wordmark-bottom',
      'PET PRODUCTS',
      WORDMARK_FONT,
      textOptions,
      scene,
      earcut,
    )

    if (topLine && bottomLine) {
      topLine.material = wordmarkMaterial
      bottomLine.material = wordmarkMaterial
      topLine.parent = mark
      bottomLine.parent = mark

      const topSize = getMeshSize(topLine)
      const bottomSize = getMeshSize(bottomLine)
      const targetWidth = Math.max(topSize.width, bottomSize.width)

      const topScale = targetWidth / topSize.width
      const bottomScale = targetWidth / bottomSize.width
      topLine.scaling.setAll(topScale)
      bottomLine.scaling.setAll(bottomScale)

      const lineGap = 3
      const topHeight = topSize.height * topScale
      const bottomHeight = bottomSize.height * bottomScale
      topLine.position.y = (bottomHeight + lineGap) / 2
      bottomLine.position.y = -(topHeight + lineGap) / 2

      const radius = getMaxDistanceFromTarget([topLine, bottomLine], camera.target)
      const fitRadius = getFitRadius(engine, camera, radius + BOB_OFFSET_PADDING)
      camera.radius = fitRadius
      camera.lowerRadiusLimit = fitRadius
      camera.upperRadiusLimit = fitRadius
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let rotationPhase = mark.rotation.y

    scene.registerBeforeRender(() => {
      if (reduceMotion) return

      const t = performance.now() * 0.001
      const deltaSeconds = engine.getDeltaTime() * 0.001
      const biasAngle = rotationPhase + FRONT_BIAS_OFFSET
      const backSweepFactor = Math.pow((1 - Math.cos(biasAngle)) * 0.5, SPIN_BIAS_POWER)
      const spinSpeed =
        FRONT_DWELL_SPIN_SPEED + (BACK_SWEEP_SPIN_SPEED - FRONT_DWELL_SPIN_SPEED) * backSweepFactor

      rotationPhase += spinSpeed * deltaSeconds
      mark.rotation.y = rotationPhase
      mark.position.y = Math.sin(t * 1.2) * 0.04
      mark.rotation.z = Math.sin(t * 0.95) * 0.018
    })

    engine.runRenderLoop(() => {
      scene.render()
    })

    const handleResize = () => {
      engine.resize()

      if (!topLine || !bottomLine) return

      const radius = getMaxDistanceFromTarget([topLine, bottomLine], camera.target)
      const fitRadius = getFitRadius(engine, camera, radius + BOB_OFFSET_PADDING)
      camera.radius = fitRadius
      camera.lowerRadiusLimit = fitRadius
      camera.upperRadiusLimit = fitRadius
    }
    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
      scene.dispose()
      engine.dispose()
    }
  }, [])

  return (
    <div className="relative h-full w-full">
      <div className="absolute inset-0">
        <div className="pointer-events-none absolute inset-0 bg-soft-radial opacity-70 blur-xl" />
        <canvas ref={canvasRef} className="relative h-full w-full" />
      </div>
      <PawPrintOverlay />
    </div>
  )
}

export default LogoScene
