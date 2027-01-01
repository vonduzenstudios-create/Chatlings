import * as THREE from 'three';
import { BONES_GLSL, DISSOLVE, EMBER, fades, FOLK, FRAG_HEAD, HEAD, PAINT, PEOPLE_PLACE, SPLATS, STAINED, WEATHER, WORLD_PLACE, type MaterialSet, type SharedUniforms } from '../kit/material';
import { CHART_ROWS, LAYERS, makeChart, makeTiles, TILE, TILE_SIZE } from './tiles';

/**
 * The better models' one material. It places things exactly as today's does, and adds a surface (from tiles.ts),
 * shade in corners that is baked into the shapes, light that shines through skin and leaves, and soft edges on cloth.
 */
let tiles: { value: THREE.Texture } | null = null, chart: { value: THREE.Texture } | null = null;

/** The picture of all surfaces, for others who draw with them. */
export const tileTexture = () => (tiles ??= { value: makeTiles() });

const SURFACE = /* glsl */ `
vec3 slopeLoc = vec3( 0. );
float shadeOf = .5, roughOf = .88;
int layer = int( vTile + .5 );
{
  if ( layer > 0 ) {
    float size = SIZES[ layer ];
    vec3 w = pow( abs( normalize( vLocN ) ), vec3( 5. ) );
    w /= w.x + w.y + w.z;
    vec4 t = vec4( 0. );
    vec3 q = vLoc / size, qx = dFdx( q ), qy = dFdy( q );
    if ( w.z > .03 ) { vec4 a = textureGrad( tTiles, vec3( q.xy, float( layer ) ), qx.xy, qy.xy ); t += a * w.z; slopeLoc.xy += ( a.xy - .5 ) * w.z; }
    if ( w.x > .03 ) { vec4 a = textureGrad( tTiles, vec3( q.zy, float( layer ) ), qx.zy, qy.zy ); t += a * w.x; slopeLoc.zy += ( a.xy - .5 ) * w.x; }
    if ( w.y > .03 ) { vec4 a = textureGrad( tTiles, vec3( q.xz, float( layer ) ), qx.xz, qy.xz ); t += a * w.y; slopeLoc.xz += ( a.xy - .5 ) * w.y; }
    // Slopes were stored as a quarter of the rise over two texels.
    slopeLoc *= 2.;
    shadeOf = t.z; roughOf = t.w;
  }
}
vec3 paint = vPaint.rgb;
#ifdef PEOPLE
if ( vPattern > .5 && vPattern < 1.5 ) {
  // Each stitch is one square of the chart, bent into a V.
  vec2 st = vec2( vLoc.x * 8., vLoc.y * 8. );
  float h = fract( st.x ) - .5;
  vec2 cell = vec2( floor( st.x ), floor( st.y + abs( h ) * 1.5 ) );
  vec4 knit = texelFetch( tChart, ivec2( int( mod( cell.x, 16. ) ), clamp( int( cell.y ), 0, ${CHART_ROWS - 1} ) ), 0 );
  float far = smoothstep( .5, 1.4, max( fwidth( st.x ), fwidth( st.y ) ) );
  knit = mix( knit, texture( tChart, vec2( st.x / 16., ( st.y + .5 ) / ${CHART_ROWS}. ) ), far );
  paint = mix( paint, pow( knit.rgb / max( knit.a, .01 ), vec3( 2.2 ) ), knit.a );
}
#endif
paint *= shadeOf * 2.;
`;

/** The same for whoever draws these shapes with a shader of their own. It needs vPaint, vLoc, vLocN and vTile, and gives `paint` and `layer`. */
export const surfaceShader = {
  head: `uniform highp sampler2DArray tTiles;\nconst float SIZES[ ${LAYERS} ] = float[ ${LAYERS} ]( ${TILE_SIZE.map((s) => s.toFixed(4)).join(', ')} );\n`,
  body: SURFACE,
};

const BUMP = /* glsl */ `
{
  // Tilts the normal by the slope of the surface, without needing to know how the piece is turned.
  float size = layer > 0 ? SIZES[ layer ] : 1.;
  vec3 g = slopeLoc * uBump;
  vec3 px = dFdx( vLoc ), py = dFdy( vLoc );
  vec2 dh = vec2( dot( g, px ), dot( g, py ) ) * UNIT;
  vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
  float det = dot( sx, r1 );
  vec3 gr = sign( det ) * ( dh.x * r1 + dh.y * r2 );
  normal = normalize( abs( det ) * normal - gr );
}
`;

const FINISH = /* glsl */ `
{
  vec3 V = normalize( vViewPosition );
  float day = 1. - uNight * .8, rim = pow( 1. - saturate( dot( normal, V ) ), 3. );
  #ifndef USE_ENVMAP
    float up = dot( reflect( - V, normal ), ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz );
    vec3 sky = mix( vec3( .32, .3, .27 ), vec3( .95, 1.02, 1.1 ), smoothstep( -.15, .5, up ) );
    outgoingLight += vPaint.a * diffuseColor.rgb * sky * day * .75 * vAo;
    outgoingLight += vPaint.a * vPaint.a * sky * day * ( .03 + .25 * rim ) * vAo;
  #endif
  #ifdef PEOPLE
    outgoingLight += diffuseColor.rgb * rim * .35 * day * vAo;
    ${EMBER}
  #endif
}
#include <opaque_fragment>
`;

/** After the ordinary light: shade in corners, and light that goes through things. */
const LIGHTS = /* glsl */ `
#include <lights_fragment_end>
{
  // Corners get darker and a little warmer, as light bounces about in them.
  vec3 ao = pow( vec3( vAo ), vec3( .85, 1., 1.1 ) );
  reflectedLight.indirectDiffuse *= ao;
  reflectedLight.indirectSpecular *= vAo;
  reflectedLight.directDiffuse *= mix( vec3( 1. ), ao, .45 );
  reflectedLight.directSpecular *= vAo;
  #if NUM_DIR_LIGHTS > 0
    vec3 L = directionalLights[ 0 ].direction, glow = directionalLights[ 0 ].color * diffuseColor.rgb;
    float ndl = dot( normal, L );
    if ( layer == ${TILE.skin} ) reflectedLight.directDiffuse += glow * vec3( .07, .018, .008 ) * smoothstep( -.45, .1, ndl ) * ( 1. - smoothstep( .1, .7, ndl ) ) * vAo;
    if ( layer == ${TILE.leaf} ) reflectedLight.directDiffuse += glow * vec3( .2, .26, .06 ) * saturate( .35 - ndl ) * vAo;
  #endif
}
`;

function patch(m: THREE.Material, kind: 'world' | 'people', shared: SharedUniforms, depthOnly: boolean, bump: { value: number }) {
  const people = kind === 'people', place = people ? PEOPLE_PLACE : WORLD_PLACE;
  tiles = tileTexture();
  chart ??= { value: makeChart() };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, { tTiles: tiles, tChart: chart, uBump: bump });
    const vary = /* glsl */ `varying vec3 vLoc; varying vec3 vLocN; varying float vTile; varying float vAo; varying float vPattern;\n`;
    sh.vertexShader = `${shared.uClear ? FOLK : ''}#define SEED ${people ? '0.' : 'iMore.z'}\n${HEAD}${people ? BONES_GLSL : 'uniform float uSnow, uWet, uWind;\nvarying float vSnow;\n'}attribute vec4 aLoc; attribute vec4 aLocN;\n${vary}${sh.vertexShader}`;
    if (depthOnly) {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `${place}\nvec3 transformed = placed;`);
      return;
    }
    if (shared.uClear) fades(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <beginnormal_vertex>', `${place}\nvec3 objectNormal = ${people ? 'iTurn * ( bent * ( swell * ( mTurn * normal ) ) )' : 'iTurn * ( mTurn * normal )'};
        vFlash = ${people ? 'iBody.y' : '0.'};${people ? STAINED : ''}\n${PAINT}${people ? '' : WEATHER}
        vLoc = aLoc.xyz; vTile = aLoc.w; vLocN = aLocN.xyz; vAo = aLocN.w; vPattern = ${people ? 'aMat.z' : '0.'};`)
      .replace('#include <begin_vertex>', 'vec3 transformed = placed;');
    // Knitting is measured in stitches; everything else in metres.
    sh.fragmentShader = `${people ? '#define PEOPLE\nvarying vec4 vStain;\nuniform float uSplat;\n' : 'varying float vSnow;\n'}${FRAG_HEAD}${vary}uniform highp sampler2DArray tTiles;\nuniform sampler2D tChart;\nuniform float uBump;
#define UNIT ( layer == ${TILE.knit} ? .1 : 1. )
const float SIZES[ ${LAYERS} ] = float[ ${LAYERS} ]( ${TILE_SIZE.map((s) => s.toFixed(4)).join(', ')} );\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `${SURFACE}\ndiffuseColor.rgb = ${people ? 'paint' : 'mix( paint, vec3( .8, .86, .94 ), smoothstep( .28, .4, vSnow ) )'};${people ? SPLATS + DISSOLVE : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp( mix( roughOf, .2, ${people ? 'max( vPaint.a * ( 1. - petrified ), gloss )' : 'vPaint.a'} * .85 ), .08, 1. );`)
      .replace('#include <metalnessmap_fragment>', `#ifdef USE_ENVMAP
        float metalnessFactor = smoothstep( .5, .8, vPaint.a ) * ( layer == ${TILE.metal} ? 1. : 0. );
        #else
        float metalnessFactor = 0.;
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BUMP}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = emissive * vPaint.rgb + vLit;')
      .replace('#include <lights_fragment_end>', LIGHTS)
      .replace('#include <opaque_fragment>', FINISH);
  };
  m.customProgramCacheKey = () => `fine-${kind}-${depthOnly}-${!!shared.uClear}`;
  return m;
}

/** Gives an ordinary material with colours at its corners the same surfaces. The shape needs aLoc, aLocN and aShine, see props.ts. */
export function surfaces(sh: THREE.WebGLProgramParametersWithUniforms, lit: { value: number }, gloss: number) {
  Object.assign(sh.uniforms, { tTiles: tileTexture(), uBump: { value: 1 }, uLit: lit });
  const vary = 'varying vec3 vLoc; varying vec3 vLocN; varying float vTile; varying float vAo; varying float vShine;\n';
  sh.vertexShader = `attribute vec4 aLoc; attribute vec4 aLocN; attribute float aShine;\n${vary}${sh.vertexShader}`
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = aLoc.xyz; vTile = aLoc.w; vLocN = aLocN.xyz; vAo = aLocN.w; vShine = aShine;');
  sh.fragmentShader = `${vary}uniform highp sampler2DArray tTiles;\nuniform float uBump, uLit;
#define UNIT 1.
const float SIZES[ ${LAYERS} ] = float[ ${LAYERS} ]( ${TILE_SIZE.map((s) => s.toFixed(4)).join(', ')} );\n` + sh.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>\nvec4 vPaint = vec4( diffuseColor.rgb, vShine );\n${SURFACE}\ndiffuseColor.rgb = paint;`)
    .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp( mix( roughOf, .2, max( vShine * .85, ${gloss.toFixed(3)} ) ), .08, 1. );`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BUMP}`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLit;')
    .replace('#include <opaque_fragment>', /* glsl */ `{
      float up = dot( reflect( - normalize( vViewPosition ), normal ), ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz );
      outgoingLight += vShine * diffuseColor.rgb * mix( vec3( .32, .3, .27 ), vec3( .95, 1.02, 1.1 ), smoothstep( -.15, .5, up ) ) * ( 1. - min( 1., uLit * 1.6 ) ) * .75;
    }
    #include <opaque_fragment>`);
}

export function fineMaterials(kind: 'world' | 'people', shared: SharedUniforms): MaterialSet {
  const bump = { value: 1 };
  return {
    main: patch(new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0 }), kind, shared, false, bump),
    depth: patch(new THREE.MeshDepthMaterial(), kind, shared, true, bump),
  };
}
