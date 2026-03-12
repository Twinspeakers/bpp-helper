import { useEffect, useRef } from 'react'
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

const PIP_SCENE_EDITOR = {
  camera: {
    alpha: -Math.PI / 2,
    beta: Math.PI / 2.3,
    radius: 5.5,
    target: { x: 0, y: 0, z: 0 },
  },
  fit: {
    targetFillRatio: 1.00,
    cameraPadding: 1.02,
    bobOffsetPadding: 0.24,
  },
  mark: {
    scale: 0.14,
    position: { x: 0, y: -0.82, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
  },
  text: {
    size: 8,
    resolution: 48,
    depth: 1.2,
    lineGap: 3,
  },
  motion: {
    frontDwellSpinSpeed: 0.22,
    backSweepSpinSpeed: 6.4,
    spinBiasPower: 1.65,
    frontBiasOffset: 0,
    bobAmplitudeY: 0.03,
    bobSpeed: 1.2,
    tiltAmplitudeZ: 0.014,
    tiltSpeed: 0.95,
  },
} as const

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

function getFitRadius(
  engine: Engine,
  camera: ArcRotateCamera,
  objectRadius: number,
  targetFillRatio: number,
  cameraPadding: number,
): number {
  const renderWidth = Math.max(1, engine.getRenderWidth())
  const renderHeight = Math.max(1, engine.getRenderHeight())
  const aspect = renderWidth / renderHeight
  const halfVerticalFov = camera.fov * 0.5
  const verticalTan = Math.tan(halfVerticalFov)
  const horizontalTan = verticalTan * aspect

  const fitHeight = objectRadius / (targetFillRatio * verticalTan)
  const fitWidth = objectRadius / (targetFillRatio * horizontalTan)

  return Math.max(fitHeight, fitWidth) * cameraPadding
}

function PipLogoScene() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const controls = PIP_SCENE_EDITOR
    const ownerWindow = canvas.ownerDocument.defaultView ?? window
    const engine = new Engine(
      canvas,
      true,
      {
        stencil: true,
        antialias: true,
      },
      true,
    )

    const scene = new Scene(engine)
    scene.clearColor = new Color4(0, 0, 0, 0)

    const camera = new ArcRotateCamera(
      'pip-logo-camera',
      controls.camera.alpha,
      controls.camera.beta,
      controls.camera.radius,
      new Vector3(
        controls.camera.target.x,
        controls.camera.target.y,
        controls.camera.target.z,
      ),
      scene,
    )
    camera.useAutoRotationBehavior = false

    const mark = new TransformNode('pip-mark', scene)
    mark.scaling.setAll(controls.mark.scale)
    mark.position.set(
      controls.mark.position.x,
      controls.mark.position.y,
      controls.mark.position.z,
    )
    mark.rotation.set(
      controls.mark.rotation.x,
      controls.mark.rotation.y,
      controls.mark.rotation.z,
    )

    const wordmarkMaterial = new StandardMaterial('pip-wordmark', scene)
    wordmarkMaterial.diffuseColor = Color3.FromHexString(PRIMARY_GREEN)
    wordmarkMaterial.emissiveColor = Color3.FromHexString(PRIMARY_GREEN)
    wordmarkMaterial.specularColor = Color3.Black()
    wordmarkMaterial.specularPower = 0
    wordmarkMaterial.disableLighting = true

    const textOptions = {
      size: controls.text.size,
      resolution: controls.text.resolution,
      depth: controls.text.depth,
    }

    const topLine = CreateText(
      'pip-wordmark-top',
      'BUDGET',
      WORDMARK_FONT,
      textOptions,
      scene,
      earcut,
    )
    const bottomLine = CreateText(
      'pip-wordmark-bottom',
      'PET PRODUCTS',
      WORDMARK_FONT,
      textOptions,
      scene,
      earcut,
    )

    const fitCamera = () => {
      if (!topLine || !bottomLine) return
      const radius = getMaxDistanceFromTarget([topLine, bottomLine], camera.target)
      const fitRadius = getFitRadius(
        engine,
        camera,
        radius + controls.fit.bobOffsetPadding,
        controls.fit.targetFillRatio,
        controls.fit.cameraPadding,
      )
      camera.radius = fitRadius
      camera.lowerRadiusLimit = fitRadius
      camera.upperRadiusLimit = fitRadius
    }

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

      const topHeight = topSize.height * topScale
      const bottomHeight = bottomSize.height * bottomScale
      topLine.position.y = (bottomHeight + controls.text.lineGap) / 2
      bottomLine.position.y = -(topHeight + controls.text.lineGap) / 2
    }

    fitCamera()

    const reduceMotion = ownerWindow.matchMedia('(prefers-reduced-motion: reduce)').matches
    let rotationPhase = controls.mark.rotation.y

    scene.registerBeforeRender(() => {
      if (reduceMotion) return

      const t = performance.now() * 0.001
      const deltaSeconds = engine.getDeltaTime() * 0.001
      const biasAngle = rotationPhase + controls.motion.frontBiasOffset
      const backSweepFactor = Math.pow((1 - Math.cos(biasAngle)) * 0.5, controls.motion.spinBiasPower)
      const spinSpeed =
        controls.motion.frontDwellSpinSpeed +
        (controls.motion.backSweepSpinSpeed - controls.motion.frontDwellSpinSpeed) * backSweepFactor

      rotationPhase += spinSpeed * deltaSeconds
      mark.rotation.y = rotationPhase
      mark.position.y =
        controls.mark.position.y + Math.sin(t * controls.motion.bobSpeed) * controls.motion.bobAmplitudeY
      mark.rotation.z =
        controls.mark.rotation.z + Math.sin(t * controls.motion.tiltSpeed) * controls.motion.tiltAmplitudeZ
    })

    engine.runRenderLoop(() => {
      scene.render()
    })

    const handleResize = () => {
      engine.resize()
      fitCamera()
    }

    ownerWindow.addEventListener('resize', handleResize)

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleResize)
      observer.observe(canvas)
    }

    return () => {
      ownerWindow.removeEventListener('resize', handleResize)
      observer?.disconnect()
      scene.dispose()
      engine.dispose()
    }
  }, [])

  return (
    <div className="h-full w-full">
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  )
}

export default PipLogoScene
