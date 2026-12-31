import * as THREE from 'three';
import type { ModelId } from '../catalogue';
import { surfaceShader, tileTexture } from '../fine/material';
import { TILE } from '../fine/tiles';
import type { Batch } from '../kit/batch';
import { FRAG_HEAD, HEAD, LOOK_CELLS, WORLD_MOVE_CELLS, type MaterialSet, type SharedUniforms } from '../kit/material';
import { Slot } from '../kit/paint';
import { SHED_STEPS } from '../kit/sculpt';

/**
 * Trees and bushes in the distance. Each is one flat card that always faces the camera, with a picture of the real model on it,
 * so it looks the same as from close by and costs next to nothing. The pictures are taken when the page opens, from all sides
 * and three heights, and a card shows a blend of the four that were taken closest to where the camera is.
 */

/** Which models have pictures, and how many pixels tall each picture is. The low ones go first when they get far away. */
const TALL = ['tree_oak', 'tree_pine', 'tree_street', 'tree_palm', 'tree_dead', 'tree_tall_pine', 'tree_birch', 'tree_maple', 'tree_yew', 'tree_forest_oak', 'tree_willow', 'tree_poplar', 'mangrove', 'snow_fir', 'burnt_tree', 'cactus'] as const satisfies readonly ModelId[];
const SMALL = ['bush', 'gorse', 'hedgerow', 'hedge'] as const satisfies readonly ModelId[];
const PIXELS = { tall: 128, small: 96 };

export type CardKind = 'tall' | 'small';
const KIND = new Map<ModelId, CardKind>([...TALL.map((id) => [id, 'tall'] as const), ...SMALL.map((id) => [id, 'small'] as const)]);
export const cardKind = (id: ModelId): CardKind | undefined => KIND.get(id);

/** Pictures are taken from this many sides, and from these heights in degrees. Seen from higher up a tree keeps the last one. */
const SIDES = 12, HEIGHTS = [2, 28, 58].map((d) => (d * Math.PI) / 180);
/** How many times finer the pictures are drawn before they are scaled down. */
const FINER = 2;
/** Low plants fade away between these distances, in metres through a normal lens. */
export const SMALL_GONE = [750, 1000] as const;

/**
 * From where on a plant changes from its full shape to the simpler one, and from that to a card, in metres through a normal lens
 * for one of the usual size. Around both, one melts into the other. The shader knows the same formulas.
 */
export const FADE = { a: (radius: number) => 14 + Math.min(9 * radius, 22), b: (radius: number) => 16 * radius, aTo: 1.18, bFrom: 0.84 };
const FADE_GLSL = /* glsl */ `
/** How much of the full shape has made way for the simpler one, and how much of that for the card. */
vec2 meltAt( vec3 middle, float radius, float size ) {
  float away = max( 0., distance( cameraPosition, middle ) - ( radius * size + 6. ) ) * uLens / size;
  float a = 14. + min( 9. * radius, 22. ), b = 16. * radius;
  return vec2( smoothstep( a, a * ${FADE.aTo}, away ), smoothstep( b * ${FADE.bFrom}, b, away ) );
}
`;
/** A fine pattern of dots. What melts away and what comes instead leave out opposite ones, so together they are always whole. */
const DOTS_GLSL = /* glsl */ `float dots() { return fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( .06711056, .00583715 ) ) ) ); }\n`;

export interface Melting { /** How far the lens is zoomed in, as in View. */ uLens: { value: number }; /** 0 as long as there are no pictures. */ uCards: { value: number } }

/** What fineMaterials puts in the place of three.js's own first line about where a point is. */
const PLACED = 'vec3 transformed = placed;';

/** Makes the material of a leafy shape melt into the next level of detail. `lod` is which one it draws. */
export function melts(material: THREE.Material, lod: 0 | 1, melting: Melting) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  const uLod = { value: lod };
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    Object.assign(sh.uniforms, melting, { uLod });
    sh.vertexShader = `uniform float uLens, uCards;\nvarying vec2 vMelt;\n${sh.vertexShader}`
      .replace('void main() {', `${FADE_GLSL}\nvoid main() {`)
      .replace(PLACED, /* glsl */ `${PLACED}
        // One that is falling or lies on the ground has no picture.
        { vec4 own = cell( tMove, aInst, ${WORLD_MOVE_CELLS}, 3 ); vMelt = iTilt.x != 0. || uCards < .5 ? vec2( -1. ) : meltAt( iPlace.xyz + vec3( 0., own.z * iMore.x, 0. ), own.y, iMore.x ); }`);
    sh.fragmentShader = `uniform float uLod;\nvarying vec2 vMelt;\n${DOTS_GLSL}${sh.fragmentShader}`.replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
      if ( vMelt.x > -.5 ) { float dot_ = dots(); if ( uLod < .5 ? dot_ < vMelt.x : ( dot_ >= vMelt.x || dot_ < vMelt.y ) ) discard; }`);
  };
  material.customProgramCacheKey = () => `${key}-melts`;
  return material;
}

/** The sides that a picture is taken from, turned with the tree. `right` and `up` lie along the picture and `out` points to the camera. */
export function sideOf(side: number, height: number) {
  const a = (side / SIDES) * Math.PI * 2, e = HEIGHTS[height], out = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), right = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
  return { out, right, up: out.clone().cross(right) };
}

/** One picture holds the colour (as a root of half of it, so that dark greens stay smooth) and how much of a pixel is covered. */
const TAKES = /* glsl */ `
layout( location = 0 ) out vec4 outColor;
/** The other holds which way it faces, how far it stands out from the middle, and what it is: 0 leaves in the plant's own colour, a half other leaves, 1 wood. */
layout( location = 1 ) out vec4 outShape;
`;

/** Draws the real model for its picture: no light, no wind, and with or without its leaves. */
function photographer() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { tTiles: tileTexture(), uBare: { value: 0 }, uHalf: { value: 1 }, uMiddle: { value: 0 }, uOut: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      attribute vec4 aColor, aMat, aAnim, aLoc, aLocN;
      uniform float uBare, uHalf, uMiddle;
      uniform vec3 uOut;
      varying vec4 vPaint;
      varying vec3 vLoc, vLocN, vFaces;
      varying float vTile, vOwn, vDeep;
      void main() {
        vec3 p = position;
        if ( aMat.w > .5 ) p = mix( p, vec3( aAnim.y, ( aMat.w - 1. ) / ${SHED_STEPS}., aAnim.w ), uBare );
        vPaint = aColor; vLoc = aLoc.xyz; vTile = aLoc.w; vLocN = aLocN.xyz; vOwn = abs( aMat.x - ${Slot.primary}. ) < .5 ? 1. : 0.;
        vFaces = ( viewMatrix * vec4( normal, 0. ) ).xyz;
        vDeep = dot( p - vec3( 0., uMiddle, 0. ), uOut ) / uHalf;
        gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. );
      }`,
    fragmentShader: /* glsl */ `
      ${TAKES}
      varying vec4 vPaint;
      varying vec3 vLoc, vLocN, vFaces;
      varying float vTile, vOwn, vDeep;
      ${surfaceShader.head}
      void main() {
        ${surfaceShader.body}
        vec3 n = normalize( vFaces );
        outColor = vec4( sqrt( min( vec3( 1. ), paint * .5 ) ), 1. );
        outShape = vec4( n.xy * .5 + .5, vDeep * .5 + .5, layer == ${TILE.leaf} ? .5 - .5 * vOwn : 1. );
      }`,
  });
}

/** Scales a finished sheet of pictures down into the stack. What things are like goes on for a few pixels past their edge, so that nothing else mixes in there. */
function copier() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { tColor: { value: null }, tShape: { value: null }, uFiner: { value: FINER }, uShape: { value: false } },
    vertexShader: 'void main() { gl_Position = vec4( position.xy, 0., 1. ); }',
    fragmentShader: /* glsl */ `
      layout( location = 0 ) out vec4 outColor;
      uniform sampler2D tColor, tShape;
      uniform int uFiner;
      uniform bool uShape;
      vec4 sum = vec4( 0. );
      float covered = 0.;
      void add( ivec2 at ) {
        at = clamp( at, ivec2( 0 ), textureSize( tColor, 0 ) - 1 );
        vec4 c = texelFetch( tColor, at, 0 );
        covered += c.a;
        // Both were mixed with nothing at the edges.
        sum += uShape ? texelFetch( tShape, at, 0 ) : c;
      }
      void main() {
        ivec2 at = ivec2( gl_FragCoord.xy ) * uFiner;
        for ( int i = 0; i < uFiner; i++ ) for ( int j = 0; j < uFiner; j++ ) add( at + ivec2( i, j ) );
        if ( ! uShape ) { outColor = sum / float( uFiner * uFiner ); return; }
        for ( int far = 1; far < 6 && covered < .5; far++ ) for ( int i = -1; i < 2; i++ ) for ( int j = -1; j < 2; j++ ) add( at + uFiner / 2 + ivec2( i, j ) * far * uFiner );
        outColor = covered > .01 ? sum / covered : vec4( .5, .5, .5, 0. );
      }`,
  });
}

/** All pictures of one kind, one sheet for each shape. */
class Album {
  readonly pixels: number;
  readonly color: THREE.WebGLArrayRenderTarget;
  readonly shape: THREE.WebGLArrayRenderTarget;
  private first = new Map<ModelId, number>();

  constructor(kind: CardKind, private sheds: ReadonlySet<ModelId>, variantsOf: (id: ModelId) => number) {
    let sheets = 0;
    for (const [id, of] of KIND) if (of === kind) { this.first.set(id, sheets); sheets += variantsOf(id) * (sheds.has(id) ? 2 : 1); }
    this.pixels = PIXELS[kind];
    const stack = (pixels: number) => {
      const t = new THREE.WebGLArrayRenderTarget(pixels * SIDES, pixels * HEIGHTS.length, sheets, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
      return t;
    };
    this.color = stack(this.pixels);
    // Which way things face shows less than their outline does.
    this.shape = stack(this.pixels / 2);
  }
  /** Which sheet a shape is on. The one after it has the same tree without leaves, if it ever loses them. */
  sheet(id: ModelId, variant: number) { return this.first.get(id)! + variant * (this.sheds.has(id) ? 2 : 1); }
  get sheets() { return this.color.depth; }
}

export interface Subject { id: ModelId; variant: number; shape: THREE.BufferGeometry; /** Half of what the picture shows, and how high up its middle is, in metres. */ half: number; middle: number }

/** Takes all the pictures and has the material that shows them. */
export class Cards {
  readonly albums: Record<CardKind, Album>;
  readonly materials: Record<CardKind, MaterialSet>;
  /** Four corners, for the Batches that draw them. */
  readonly corners = new THREE.BufferGeometry();
  /** Where the sun is. */
  readonly sun = { value: new THREE.Vector3(0, 1, 0) };
  private soft = { value: 1 };

  constructor(private sheds: ReadonlySet<ModelId>, variantsOf: (id: ModelId) => number, shared: SharedUniforms, melting: Melting) {
    this.corners.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.corners.setIndex([0, 1, 2, 0, 2, 3]);
    this.albums = { tall: new Album('tall', sheds, variantsOf), small: new Album('small', sheds, variantsOf) };
    const make = (kind: CardKind): MaterialSet => ({ main: this.material(kind, shared, melting), depth: new THREE.MeshDepthMaterial() });
    this.materials = { tall: make('tall'), small: make('small') };
  }

  /** Photographs everything, one shape at a time. Can be done again if the graphics card has lost them. */
  *paint(renderer: THREE.WebGLRenderer, subjects: Iterable<Subject>): Generator<void> {
    const film = photographer(), copy = copier(), scene = new THREE.Scene(), flat = new THREE.Scene(), camera = new THREE.OrthographicCamera(), mesh = new THREE.Mesh(this.corners as THREE.BufferGeometry, film);
    const page = new THREE.Mesh(this.corners, copy);
    mesh.frustumCulled = page.frustumCulled = false;
    scene.add(mesh); flat.add(page);
    const rooms = new Map<CardKind, THREE.WebGLRenderTarget>(), clear = new THREE.Color(), gl = renderer.getContext() as WebGL2RenderingContext;
    this.soft.value = gl.getParameter(gl.SAMPLES) > 1 ? 1 : 0;
    for (const { id, variant, shape, half, middle } of subjects) {
      const kind = cardKind(id)!, album = this.albums[kind], px = album.pixels * FINER, sheet = album.sheet(id, variant);
      let room = rooms.get(kind);
      if (!room) rooms.set(kind, (room = new THREE.WebGLRenderTarget(px * SIDES, px * HEIGHTS.length, { count: 2, samples: 4, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false })));
      mesh.geometry = shape;
      Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: half * 4 });
      camera.updateProjectionMatrix();
      film.uniforms.uHalf.value = half;
      film.uniforms.uMiddle.value = middle;
      for (const bare of this.sheds.has(id) ? [0, 1] : [0]) {
        film.uniforms.uBare.value = bare;
        // The town may be drawn between two steps, so everything is left as it was found.
        const alpha = renderer.getClearAlpha(), { autoClear } = renderer, shadows = renderer.shadowMap.needsUpdate;
        renderer.getClearColor(clear);
        renderer.setClearColor(0x000000, 0);
        renderer.autoClear = false;
        renderer.shadowMap.needsUpdate = false;
        for (let h = 0; h < HEIGHTS.length; h++) for (let s = 0; s < SIDES; s++) {
          const { out, up } = sideOf(s, h);
          camera.up.copy(up);
          camera.position.copy(out).multiplyScalar(half * 2).setY(out.y * half * 2 + middle);
          camera.lookAt(0, middle, 0);
          camera.updateMatrixWorld();
          (film.uniforms.uOut.value as THREE.Vector3).copy(out);
          room.viewport.set(s * px, h * px, px, px);
          renderer.setRenderTarget(room);
          if (!h && !s) renderer.clear();
          renderer.render(scene, camera);
        }
        [copy.uniforms.tColor.value, copy.uniforms.tShape.value] = room.textures;
        for (const [to, finer] of [[album.color, FINER], [album.shape, FINER * 2]] as const) {
          copy.uniforms.uShape.value = to === album.shape;
          copy.uniforms.uFiner.value = finer;
          renderer.setRenderTarget(to, sheet + bare);
          renderer.render(flat, camera);
        }
        renderer.setRenderTarget(null);
        renderer.setClearColor(clear, alpha);
        renderer.autoClear = autoClear;
        renderer.shadowMap.needsUpdate = shadows;
      }
      yield;
    }
    // Smaller versions for further away, of all sheets at once. Three.js would make them again after every single sheet.
    for (const { color, shape } of Object.values(this.albums)) for (const { texture } of [color, shape]) {
      const own = (renderer.properties.get(texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
      if (!own) continue;
      renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, own);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      renderer.state.unbindTexture();
    }
    for (const room of rooms.values()) room.dispose();
    film.dispose();
    copy.dispose();
  }

  private material(kind: CardKind, shared: SharedUniforms, melting: Melting): THREE.Material {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0 }), album = this.albums[kind], small = kind === 'small';
    // Each pixel is covered as much as the picture says, which keeps leaves soft and calm.
    m.alphaToCoverage = true;
    // How much is covered must not end up in the picture itself, or the page behind it would shine through.
    Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared, melting, { tColor: { value: album.color.texture }, tShape: { value: album.shape.texture }, uSun: this.sun, uSoft: this.soft });
      const vary = /* glsl */ `varying vec2 vAt; flat varying vec4 vSides; flat varying vec3 vOut, vRight, vUp, vSun; flat varying vec4 vOwn; flat varying float vTurn, vHalf;
`;
      sh.vertexShader = `${HEAD}uniform float uSnow, uWet, uWind, uLens;
uniform vec3 uSun;
${vary}${sh.vertexShader}`
        .replace('void main() {', `${FADE_GLSL}
void main() {`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
          vec4 iPlace = cell( tMove, aInst, ${WORLD_MOVE_CELLS}, 0 ), iMore = cell( tMove, aInst, ${WORLD_MOVE_CELLS}, 1 ), iCard = cell( tMove, aInst, ${WORLD_MOVE_CELLS}, 3 );
          float size = iMore.x, wide = iCard.w * size;
          vec3 middle = iPlace.xyz + vec3( 0., iCard.z * size, 0. );
          vec3 toEye = normalize( cameraPosition - middle ), across = normalize( vec3( toEye.z, 0., - toEye.x ) + vec3( 1e-5, 0., 0. ) ), upward = cross( toEye, across );
          vec3 placed = middle + ( across * position.x + upward * position.y ) * wide;
          {
            // The same wind as in WORLD_PLACE.
            float h = max( 0., placed.y - iPlace.y - ${small ? '0.' : '.25 * wide'} );
            float gust = sin( uTime * .9 + iPlace.x * .13 + iPlace.z * .09 ) * .6 + sin( uTime * 2.3 + iPlace.x * .7 + h ) * .4;
            placed.x += ( gust * ( .6 + uWind * 3. ) + uWind * uWind * 5. ) * h * h * .0045 / size;
            placed.z += cos( uTime * 1.3 + iPlace.z * .4 ) * h * .012;
          }
          vAt = position.xy;
          // Which pictures were taken from closest to here. Everything from now on is as the tree itself sees it.
          mat3 back = transpose( turnY( iPlace.w ) );
          vOut = back * toEye; vRight = back * across; vUp = back * upward; vSun = back * uSun;
          float side = atan( vOut.x, vOut.z ) * ${(SIDES / (Math.PI * 2)).toFixed(6)}, high = asin( clamp( vOut.y, -1., 1. ) );
          float level = high < ${HEIGHTS[1].toFixed(5)} ? clamp( ( high - ${HEIGHTS[0].toFixed(5)} ) / ${(HEIGHTS[1] - HEIGHTS[0]).toFixed(5)}, 0., 1. ) : 1. + clamp( ( high - ${HEIGHTS[1].toFixed(5)} ) / ${(HEIGHTS[2] - HEIGHTS[1]).toFixed(5)}, 0., .9999 );
          vSides = vec4( floor( side ), floor( level ), smoothstep( .1, .9, fract( side ) ), smoothstep( .1, .9, fract( level ) ) );
          float melted = meltAt( middle, iCard.y, size ).y, away = distance( cameraPosition, middle ) * uLens;
          vOwn = vec4( iCard.x, iMore.w, ${small ? `melted * ( 1. - smoothstep( ${SMALL_GONE[0]}., ${SMALL_GONE[1]}., away ) )` : 'melted'}, iMore.z );
          vTurn = iPlace.w;
          vPaint = vec4( cell( tLook, aInst, ${LOOK_CELLS}, ${Slot.primary - 1} ).rgb, 0. );
          vLit = vec3( 0. ); vFlash = 0.; vStain = vec4( 0. );
          vHalf = iCard.w;
          vec3 objectNormal = toEye;`)
        .replace('#include <begin_vertex>', 'vec3 transformed = placed;')
        // The shadow of a tree on itself is in how its leaves are lit. Only the shadows of others fall on a card.
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4( placed + uSun * wide, 1. );');
      const N = album.pixels;
      sh.fragmentShader = /* glsl */ `${FRAG_HEAD}${vary}
        uniform float uSnow, uWet, uSoft;
        uniform highp sampler2DArray tColor, tShape;
        ${DOTS_GLSL}
        const float HIGH[ ${HEIGHTS.length} ] = float[ ${HEIGHTS.length} ]( ${HEIGHTS.map((h) => h.toFixed(5)).join(', ')} );
        vec4 seenColor = vec4( 0. ), seenShape = vec4( 0. );
        float seenDeep = 0.;
        /** Adds one of the pictures. Its pixels are moved to where they would be from here, as far as they stand out from the middle. */
        void look( float side, float level, float sheet, float share, float lod ) {
          if ( share < .004 ) return;
          float a = side * ${((Math.PI * 2) / SIDES).toFixed(6)}, e = HIGH[ int( level + .5 ) ];
          vec3 o = vec3( sin( a ) * cos( e ), sin( e ), cos( a ) * cos( e ) ), r = vec3( cos( a ), 0., - sin( a ) ), u = cross( o, r );
          vec3 p = vRight * vAt.x + vUp * vAt.y;
          vec2 corner = vec2( mod( side, ${SIDES}. ), level ), grid = vec2( ${SIDES}., ${HEIGHTS.length}. );
          float edge = 1. - exp2( lod ) / ${N}.;
          vec2 at = vec2( dot( p, r ), dot( p, u ) );
          if ( lod < 3.5 ) for ( int i = 0; i < 2; i++ ) {
            vec4 s = textureLod( tShape, vec3( ( corner + clamp( at, - edge, edge ) * .5 + .5 ) / grid, sheet ), max( 0., lod - 1. ) );
            float cover = textureLod( tColor, vec3( ( corner + clamp( at, - edge, edge ) * .5 + .5 ) / grid, sheet ), lod ).a;
            float deep = cover > .1 ? ( s.z - .5 ) * 2. : 0.;
            vec3 q = p + vOut * ( deep - dot( p, o ) ) / max( .5, dot( vOut, o ) );
            at = vec2( dot( q, r ), dot( q, u ) );
          }
          if ( max( abs( at.x ), abs( at.y ) ) > edge ) return;
          vec3 uv = vec3( ( corner + at * .5 + .5 ) / grid, sheet );
          vec4 c = textureLod( tColor, uv, lod ), s = textureLod( tShape, uv, max( 0., lod - 1. ) );
          seenColor += c * share;
          seenDeep += ( s.z * 2. - 1. ) * share * c.a;
          // Which way it faces, turned from the picture to the tree.
          vec2 n = s.xy * 2. - 1.;
          seenShape += vec4( r * n.x + u * n.y + o * sqrt( max( 0., 1. - dot( n, n ) ) ), s.w ) * share * c.a;
        }
        ${sh.fragmentShader}`
        .replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
          float dot_ = dots();
          if ( dot_ >= vOwn.z ) discard;
          float lod = clamp( log2( ${N / 2}. * max( length( dFdx( vAt ) ), length( dFdy( vAt ) ) ) ) - .35, 0., 5. );
          // While the leaves fall, some spots already show the tree without them.
          float sheet = vOwn.x + ( vOwn.y > 0. && fract( sin( dot( floor( vAt * 24. ), vec2( 12.99, 78.23 ) ) + vOwn.w * 40. ) * 4375.85 ) < vOwn.y ? 1. : 0. );
          for ( int i = 0; i < 4; i++ ) {
            float s = float( i & 1 ), h = float( i >> 1 );
            look( vSides.x + s, vSides.y + h, sheet, ( s > .5 ? vSides.z : 1. - vSides.z ) * ( h > .5 ? vSides.w : 1. - vSides.w ), lod );
          }
          float cover = mix( smoothstep( .15, .8, seenColor.a ), min( 1., seenColor.a * 1.15 ), clamp( lod * .5, 0., 1. ) );
          if ( cover < mix( .5, .06, uSoft ) ) discard;`)
        .replace('#include <color_fragment>', /* glsl */ `
          vec3 paint = seenColor.rgb / seenColor.a;
          paint *= paint * 2.;
          float bright = paint.g;
          // Where on the tree this is, as a share of how large the picture is.
          vec3 spot = vRight * vAt.x + vUp * vAt.y + vOut * seenDeep / seenColor.a;
          float what = seenShape.w / seenColor.a, leafy = 1. - smoothstep( .6, .9, what );
          // Leaves in the plant's own colour are grey in the picture, which tells them from the wood that they hang over.
          float grey = 1. - smoothstep( .03, .1, 1. - min( paint.r, min( paint.g, paint.b ) ) / max( .001, max( paint.r, max( paint.g, paint.b ) ) ) );
          paint *= mix( vec3( 1. ), vPaint.rgb, max( 1. - smoothstep( .1, .4, what ), grey * ( 1. - smoothstep( .8, .98, what ) ) ) );
          vec3 faces = normalize( seenShape.xyz + vOut * .001 );
          // Snow lies on whatever faces up. Between the leaves it stays dark.
          float snow = uSnow > 0. ? faces.y + .1 * sin( ( spot.x * 5. + spot.z * 7. ) * vHalf + vOwn.w * 9. ) - .75 * ( 1. - uSnow ) + leafy * .8 * ( bright - .62 ) : -1., damp = uWet * ( .35 + .65 * max( 0., faces.y ) );
          paint *= 1. - damp * .3;
          diffuseColor = vec4( mix( paint, vec3( .8, .86, .94 ), smoothstep( .28, .4, snow ) ), cover );`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( .88, .28, damp * .4 );')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          { float s = sin( vTurn ), c = cos( vTurn ); normal = normalize( ( viewMatrix * vec4( c * faces.x + s * faces.z, faces.y, c * faces.z - s * faces.x, 0. ) ).xyz ); }`)
        // Light that shines through the leaves, as in fine/material.ts.
        .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
            {
              // The side away from the sun lies in the shade of the rest of the tree.
              reflectedLight.directDiffuse *= mix( .45, 1., smoothstep( -.32, .22, dot( spot, vSun ) ) );
            }
            reflectedLight.directDiffuse += leafy * directionalLights[ 0 ].color * diffuseColor.rgb * vec3( .2, .26, .06 ) * saturate( .35 - dot( normal, directionalLights[ 0 ].direction ) );
          #endif`);
    };
    m.customProgramCacheKey = () => `cards-${kind}`;
    return m;
  }
}

/** For the plants of one kind, all in one list whatever their shape. */
export type CardBatch = Record<CardKind, Batch>;
