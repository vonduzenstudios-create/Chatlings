import * as THREE from 'three';
import { BONE_CELLS, BONE_ROWS, PIVOTS } from './boneTexture';
import { DATA_GLSL } from './dataTexture';
import { Glow, Slot } from './paint';
import { CLEARING_FRAGMENT, CLEARING_VERTEX } from '../people/clearing';
import { SITS } from '../people/fit';
import { B, DECK_Y, HEAD_Y, joint } from '../people/rig';
import { LID_TURN, Motion, SHED_STEPS } from './sculpt';

/** Cells per instance in the two data tables. The last of these, and the spare number in the one before, are somebody's shoulders, waist, hips, belly and behind. */
export const LOOK_CELLS = 8;
/** The last one is only for what has a card, see world/cards.ts: its sheet, its radius, how high up its middle is and half of what its picture shows. */
export const WORLD_MOVE_CELLS = 4;
export const PEOPLE_MOVE_CELLS = 4;

export interface SharedUniforms {
  uTime: { value: number };
  uNight: { value: number };
  tMove: { value: THREE.Texture };
  tLook: { value: THREE.Texture };
  tBones?: { value: THREE.Texture };
  /** Only for the crowd: what has to stay clear, see people/clearing.ts. */
  uClear?: { value: THREE.Vector4 };
  uClearTo?: { value: number };
  /** Only for the crowd: what `stain` is made of. 0 is tomato, 1 water and 2 snow. */
  uSplat?: { value: number };
  /** Only the world has weather. */
  uSnow?: { value: number };
  uWet?: { value: number };
  uWind?: { value: number };
}

type Kind = 'world' | 'people';
const JOINT = (b: number) => joint(b)[1];

export const HEAD = /* glsl */ `
attribute float aInst;
attribute vec4 aColor;
attribute vec4 aMat;
attribute vec4 aAnim;
uniform highp sampler2D tMove;
uniform highp sampler2D tLook;
uniform float uTime;
uniform float uNight;
varying vec4 vPaint;
varying vec3 vLit;
varying float vFlash;
varying vec4 vStain;
${DATA_GLSL}
mat3 turnY( float a ) { float s = sin( a ), c = cos( a ); return mat3( c, 0., -s, 0., 1., 0., s, 0., c ); }
`;

/** The motion of a moving part. Needs iPlace, TIME (seconds, different for everyone) and TRAVEL (metres rolled). */
export const MOTION = /* glsl */ `
vec3 mPos = position;
mat3 mTurn = mat3( 1. );
{
  int kind = int( aAnim.x + .5 );
  vec3 pv = aAnim.yzw;
  float tt = TIME;
  if ( kind == ${Motion.roll} ) {
    float a = TRAVEL / max( pv.y, .05 );
    float s = sin( a ), c = cos( a );
    mTurn = mat3( 1., 0., 0., 0., c, s, 0., -s, c );
    mPos = mTurn * ( mPos - pv ) + pv;
  } else if ( kind == ${Motion.spinZ} ) {
    float a = tt * .7; float s = sin( a ), c = cos( a );
    mTurn = mat3( c, s, 0., -s, c, 0., 0., 0., 1. );
    mPos = mTurn * ( mPos - pv ) + pv;
  } else if ( kind == ${Motion.spinY} ) {
    mTurn = turnY( tt * SPIN );
    mPos = mTurn * ( mPos - pv ) + pv;
  } else if ( kind == ${Motion.sway} ) {
    float h = max( 0., mPos.y - pv.y );
    float gust = sin( uTime * .9 + iPlace.x * .13 + iPlace.z * .09 ) * .6 + sin( uTime * 2.3 + iPlace.x * .7 + h ) * .4;
    mPos.x += ( gust * SWAY + LEAN ) * h * h * .0045;
    mPos.z += cos( uTime * 1.3 + iPlace.z * .4 ) * h * .012;
  } else if ( kind == ${Motion.flag} ) {
    float d = length( mPos.xz - pv.xz ) + abs( mPos.y - pv.y ) * .5;
    mPos.z += sin( uTime * 5. - d * 5. + tt * .22 ) * .09 * d;
    mPos.x += sin( uTime * 3.1 - d * 3. ) * .02 * d;
  } else if ( kind == ${Motion.bob} ) {
    mPos.y += sin( tt * 1.1 ) * .06;
    mPos.x += ( mPos.y - pv.y ) * sin( tt * .8 ) * .035;
  } else if ( kind == ${Motion.flap} ) {
    mTurn = turnY( ( sin( tt * 2.6 ) * .3 + .08 ) * sign( pv.x ) );
    mPos = mTurn * ( mPos - pv ) + pv;
  }
}
`;

/** Works out where a world vertex goes: its own motion, then the instance's place. */
export const WORLD_PLACE = /* glsl */ `
vec4 iPlace = cell( tMove, aInst, ${WORLD_MOVE_CELLS}, 0 );
vec4 iMore = cell( tMove, aInst, ${WORLD_MOVE_CELLS}, 1 ); // scale, distance travelled, seed 0-1, how bare of leaves 0-1 (or 10 plus the slope a vehicle is on)
#define SWAY ( .6 + uWind * 3. )
#define LEAN ( uWind * uWind * 5. )
#define TIME ( uTime + iMore.z * 40. )
#define TRAVEL iMore.y
#define SPIN .9
${MOTION}
if ( aAnim.x > ${Motion.soar - 0.5} ) {
  // How high it is above the place where it lies down comes instead of a tilt.
  float air = smoothstep( 1.5, 11., cell( tMove, aInst, ${WORLD_MOVE_CELLS}, 2 ).y );
  float d = max( 0., abs( mPos.x ) - aAnim.y ), beat = TIME * 2.1 - d * .22;
  float slope = air * ( .1 + .044 * d * sin( beat ) );
  mPos.y += air * ( .1 * d + .022 * d * d * sin( beat ) );
  mTurn = mat3( 1., slope * sign( mPos.x ), 0., -slope * sign( mPos.x ), 1., 0., 0., 0., 1. );
}
if ( aMat.w > .5 ) {
  // Leaves shrink into the middle of their clump, which moves with the wind like the rest of the tree.
  vec3 middle = vec3( aAnim.y, ( aMat.w - 1. ) / ${SHED_STEPS}., aAnim.w ) + ( mPos - position );
  mPos = mix( mPos, middle, iMore.w );
} else if ( iMore.w > 5. ) {
  // A vehicle on a slope, leaning along its length.
  mPos.y += mPos.z * ( iMore.w - 10. );
}
vec2 iTilt = cell( tMove, aInst, ${WORLD_MOVE_CELLS}, 2 ).xy; // how far over, and which way from its front
mat3 iTurn = turnY( iPlace.w );
if ( iTilt.x != 0. ) iTurn = turnY( iPlace.w + iTilt.y ) * mat3( 1., 0., 0., 0., cos( iTilt.x ), sin( iTilt.x ), 0., -sin( iTilt.x ), cos( iTilt.x ) ) * turnY( -iTilt.y );
vec3 placed = iTurn * ( mPos * iMore.x ) + iPlace.xyz;
`;

/** Points of a hat carry this as their pattern. */
export const HAT = 3;
/** What is carried in front of the belly with both hands. */
export const LOAD = 6;
/** So do those of the box that short people stand on, whose top is at the height of their feet, and of a fishing line, whose far end stays on the water. */
export const STEP = 4, LINE = 5;
/** Resizes a hat for the head that it is on. The numbers come from seat() in people/fit.ts. */
const HAT_SEAT = /* glsl */ `
if ( int( aMat.z + .5 ) == ${HAT} ) {
  float h0 = cell( tLook, aInst, ${LOOK_CELLS}, 0 ).a, h1 = cell( tLook, aInst, ${LOOK_CELLS}, 1 ).a, h2 = cell( tLook, aInst, ${LOOK_CELLS}, 2 ).a;
  float h3 = cell( tLook, aInst, ${LOOK_CELLS}, 3 ).a, h4 = cell( tLook, aInst, ${LOOK_CELLS}, 4 ).a, sits = cell( tLook, aInst, ${LOOK_CELLS}, 5 ).a;
  vec3 k = vec3( 1. ), q = mPos;
  if ( sits < .5 ) {
  } else if ( sits < 1.5 ) {
    k = vec3( h0, h2, h1 );
    q = vec3( q.x * h0, ${HEAD_Y + SITS} + h4 + ( q.y - ${HEAD_Y + SITS} ) * h2, q.z * h1 + h3 );
  } else if ( sits < 2.5 ) {
    k = vec3( h0, 1., h1 );
    q = vec3( q.x * h0, q.y + h3, q.z * h1 + h2 );
  } else if ( sits < 3.5 ) {
    // Collars and chin straps stay where they are.
    float e = smoothstep( 1.06, 1.16, q.y );
    k = vec3( mix( 1., h0, e ), q.y > ${HEAD_Y} ? h2 : 1., mix( 1., h1, e ) );
    q = vec3( q.x * k.x, q.y > ${HEAD_Y} ? ${HEAD_Y} + ( q.y - ${HEAD_Y} ) * h2 : q.y, q.z * k.z + h3 * e );
  } else if ( sits < 4.5 ) {
    // The string of a party hat reaches from its rim to the chin.
    float v = min( 1., ( q.y - 1.082 ) / .503 );
    q = vec3( q.y < 1.58 ? q.x * h2 / .262 : q.x, q.y > 1.585 ? q.y + h0 : ${HEAD_Y} + h1 + v * ( 1.585 + h0 - ${HEAD_Y} - h1 ), q.z - .02 );
  } else q.y += h0;
  mPos = q;
  mTurn = mat3( 1. / k.x, 0., 0., 0., 1. / k.y, 0., 0., 0., 1. / k.z ) * mTurn;
}
`;

/** From here to here up the body, the trunk takes its width from the hips, then the waist, then the shoulders, and the neck fits the head. */
const BODY = /* glsl */ `
/** How many times its usual size the trunk is at a height: across, in front and behind. */
vec3 trunkAt( float y, vec4 wide, float rear, float neck ) {
  float w = mix( mix( wide.z, wide.y, smoothstep( .54, .7, y ) ), wide.x, smoothstep( .74, .94, y ) );
  float b = ( y - .68 ) / .14, r = ( y - .56 ) / .1;
  float belly = wide.w * exp( - b * b );
  return mix( vec3( w + belly * .18, w + belly, w + rear * exp( - r * r ) ), vec3( neck ), smoothstep( .99, 1.06, y ) );
}
/** How much arms and what they hold make way for the trunk, this far from its middle. */
float reach( float r ) { float far = max( 0., r - .2 ) / .4; return 1. / ( 1. + far * far ); }
/** Which way, and how far, a point on or near the trunk moves as the trunk grows. What is further out keeps its own size. */
vec3 pushed( vec3 q, vec3 k ) {
  float r = length( vec2( q.x, q.z / .76 ) ), front = smoothstep( -.05, .05, q.z );
  return vec3( q.x * ( k.x - 1. ), 0., q.z * ( mix( k.z, k.y, front ) - 1. ) ) * min( 1., .205 / max( r, .001 ) );
}
`;

/**
 * Gives the body its own proportions, see people/physique.ts. Everybody shares one set of animations, so this happens in two steps.
 * First each part gets thicker or thinner where it is, before the bones move it. Then, in GROWN, the legs are made longer or shorter from
 * the ground up, everything above is resized round the hips, and the head round the neck. So the feet stay on the ground, hands that meet
 * go on meeting, and arms go round a belly instead of through it. All of it follows from where a point is and which bone it is on, so it
 * fits every piece of clothing. \`swell\` is for the normals.
 */
const PHYSIQUE = /* glsl */ `
vec3 fat = mPos, grew = vec3( 0. );
mat3 swell = mat3( 1. );
#ifdef FOLK
vec4 iSize = cell( tMove, aInst, ${PEOPLE_MOVE_CELLS}, 3 ); // how large they are above the hips, their head, their shoes, and how far they are off the ground
vec4 iWide = cell( tLook, aInst, ${LOOK_CELLS}, 7 ) / iSize.x; // shoulders, waist, hips, belly
int bone0 = int( aBone.x + .5 ), bone1 = int( aBone.y + .5 );
float second = aBone.z / 255.;
#define IS_LEG( b ) ( b >= ${B.thighL} && b <= ${B.footR} ? 1. : 0. )
#define IS_FOOT( b ) ( b == ${B.footL} || b == ${B.footR} ? 1. : 0. )
float onLeg = mix( IS_LEG( bone0 ), IS_LEG( bone1 ), second ), onFoot = mix( IS_FOOT( bone0 ), IS_FOOT( bone1 ), second );
bool onArm = bone0 >= ${B.armL} && bone0 <= ${B.handR}, inHand = bone0 == ${B.held} || bone0 == ${B.off} || bone0 == ${B.staff} || bone0 == ${B.ride};
bool onHead = bone0 == ${B.head} || ( bone0 >= ${B.eyes} && bone0 <= ${B.mouth} ), onTrunk = ! onArm && ! inHand && ! onHead && onLeg < .999;
float rearOf = cell( tLook, aInst, ${LOOK_CELLS}, 6 ).a / iSize.x, neckOf = iSize.y / iSize.x * ( .65 + .35 * min( 1.9, iWide.x ) );
float side = sign( position.x );
if ( onTrunk ) {
  float y = bone0 == ${B.back} ? min( mPos.y, .95 ) : mPos.y;
  vec3 k = trunkAt( y, iWide, rearOf, neckOf ), move = pushed( mPos, k );
  bool isLoad = int( aMat.z + .5 ) == ${LOAD};
  if ( isLoad ) move = pushed( vec3( 0., .8, .38 ), trunkAt( .8, iWide, rearOf, neckOf ) ) * reach( .5 );
  // How fast it widens on the way up turns the surface up or down.
  vec3 more = ( pushed( mPos, trunkAt( y + .015, iWide, rearOf, neckOf ) ) - pushed( mPos, trunkAt( y - .015, iWide, rearOf, neckOf ) ) ) / .03;
  grew = move;
  fat += move;
  // Capes hang clear of a breastplate.
  if ( bone0 == ${B.back} ) fat.z -= .02 + .03 * max( 0., k.z - 1. );
  vec2 f = vec2( abs( mPos.x ) > .01 ? 1. + move.x / mPos.x : k.x, abs( mPos.z ) > .01 ? 1. + move.z / mPos.z : mix( k.z, k.y, .5 ) );
  if ( ! isLoad ) swell = mat3( 1. / f.x, - more.x / f.x, 0., 0., 1., 0., 0., - more.z / f.y, 1. / f.y );
}
if ( onArm ) {
  // Thicker or thinner round its own middle.
  float mid = side * ( .204 + ( .99 - mPos.y ) * .115 - max( 0., .8 - mPos.y ) * .02 ), thick = iBody.z / iSize.x;
  // Strong arms are strongest below the elbow.
  thick = mix( thick, min( thick, 1. + ( thick - 1. ) * .55 ), smoothstep( .74, .92, mPos.y ) );
  fat.x = mid + ( mPos.x - mid ) * thick;
  fat.z = mPos.z * thick;
}
if ( onLeg > 0. ) {
  float mid = .098 + ( .57 - mPos.y ) * .012, x = abs( mPos.x ), thick = iBody.x / iClip.w, shoe = iSize.z / iClip.w;
  float stance = max( thick * .92, mix( 1., iWide.z * iSize.x, .55 ) / max( 1., iClip.w ) );
  // Feet stand under the legs, and are as large as they like.
  float out_ = mid * ( stance - thick ) * smoothstep( 0., .07, x );
  // Shins reach down to the shoes, however long the legs are.
  vec3 leg = vec3( side * ( x * thick + out_ ), mPos.y * mix( shoe, 1., smoothstep( .12, .36, mPos.y ) ), mPos.z * thick ), foot = vec3( side * ( mid * stance + ( x - mid ) * shoe ), mPos.y * shoe, mPos.z * shoe );
  fat = mix( fat, mix( leg, foot, onFoot / onLeg ), onLeg );
}
#endif
`;
/** Only the crowd is made of people. Animals, the beast and the guard dog have skeletons of their own, and are only made larger or smaller. */
export const FOLK = '#define FOLK\n';
/** The second step, once the bones have moved everything. */
const GROWN = /* glsl */ `
#ifndef FOLK
stood *= iClip.w;
#else
if ( int( aMat.z + .5 ) == ${STEP} ) stood = vec3( mPos.x, mPos.y * max( 0., iSize.w ), mPos.z );
else {
  vec3 hips = pivotAt( ${PIVOTS.hips} );
  float above = 1. - onLeg, upper = iSize.x / iClip.w;
  if ( bone0 == ${B.ride} ) {
    // Under their feet it goes with the legs, and under an arm or on a hand with the rest.
    if ( ( skin * vec4( 0., 0., 0., 1. ) ).y < hips.y - .15 ) {
      above = 0.;
      inHand = false;
      // A skateboard keeps its size, apart from making room for large shoes, and its top stays under the soles.
      vec3 deck = vec3( 0., ${DECK_Y}, 0. );
      stood = skin * vec4( deck, 1. ) + mat3( skin ) * ( ( mPos - deck ) * vec3( max( 1., iSize.z ), 1., max( 1., iSize.z ) ) / iClip.w );
    }
  }
  if ( onArm || inHand ) {
    // A hand and what it holds move as one.
    vec3 held = vec3( ${joint(B.held).map((v) => v.toFixed(3)).join(', ')} ), mid = onArm && bone0 != ${B.handL} && bone0 != ${B.handR} ? vec3( side * ( .204 + ( .99 - mPos.y ) * .115 ), mPos.y, 0. ) : bone0 == ${B.ride} ? vec3( 0. ) : vec3( bone0 == ${B.handL} || bone0 == ${B.off} ? - held.x : held.x, held.yz );
    vec3 at = skin * vec4( mid, 1. );
    mat4x3 chest = iClip.z > .002 ? boneAt( iClip.x, ${B.chest} ) * ( 1. - iClip.z ) + boneAt( iClip.y, ${B.chest} ) * iClip.z : boneAt( iClip.x, ${B.chest} );
    vec3 q = ( at - chest[ 3 ] ) * mat3( chest );
    float r = length( vec2( q.x, q.z / .76 ) ), toHead = distance( at, pivotAt( ${PIVOTS.head} ) );
    float near = smoothstep( .28, .46, q.y ) * mix( 1., smoothstep( .24, .4, toHead ), smoothstep( 1., 1.12, q.y ) ) * reach( r );
    // Below the widest part of a belly arms hang straight down, unless the hips are wider still.
    vec3 move = pushed( q, max( trunkAt( min( q.y, .98 ), iWide, rearOf, iWide.x ), trunkAt( clamp( q.y, .7, .98 ), iWide, rearOf, iWide.x ) ) );
    move.xz += normalize( q.xz + vec2( 1e-4 ) ) * max( 0., iBody.z / iSize.x - 1. ) * .05 * smoothstep( 0., .1, r );
    stood += mat3( chest ) * move * near;
    // Near the face it goes with the head, so that a phone is still at the ear and a spoon at the mouth.
    vec3 neck = pivotAt( ${PIVOTS.neck} );
    stood += ( at - neck ) * ( iSize.y / iSize.x - 1. ) * ( 1. - smoothstep( .3, .5, toHead ) );
  }
  // Shoulders move outwards on the chest, also where the cloth goes along with a raised arm.
  if ( onTrunk && ( bone1 == ${B.armL} || bone1 == ${B.armR} ) ) {
    mat3 chest = mat3( boneAt( iClip.x, ${B.chest} ) );
    if ( iClip.z > .002 ) chest = chest * ( 1. - iClip.z ) + mat3( boneAt( iClip.y, ${B.chest} ) ) * iClip.z;
    stood += ( chest - mat3( skin ) ) * grew;
  }
  if ( onHead ) { vec3 neck = pivotAt( ${PIVOTS.neck} ); stood = neck + ( stood - neck ) * ( iSize.y / iSize.x ); }
  stood = ( hips + ( stood - hips ) * mix( 1., upper, above ) ) * iClip.w;
  stood.y += iSize.w;
  // However tall they are, the float lies on the water.
  if ( int( aMat.z + .5 ) == ${LINE} ) stood = mix( stood, skin * vec4( mPos, 1. ), aMat.w / 255. );
}
#endif
`;

/**
 * Works out where a person's vertex goes. Every animation is stored as bone positions in a texture;
 * each person points at a row for the current clip and one for the clip they are leaving.
 */
export const PEOPLE_PLACE = /* glsl */ `
vec4 iPlace = cell( tMove, aInst, ${PEOPLE_MOVE_CELLS}, 0 );
vec4 iClip = cell( tMove, aInst, ${PEOPLE_MOVE_CELLS}, 1 ); // row now, row before, weight of before, how long the legs are
vec4 iBody = cell( tMove, aInst, ${PEOPLE_MOVE_CELLS}, 2 ); // how thick the legs are, flash, how thick the arms are, and one of three things: how much tomato is on them (0 to 1), 1 plus how much of them is stone (over 1, up to 2), or how they are tilted (4096 and up)
mat4x3 skin;
{
  #ifdef FAR
    int b = int( aBone.x + .5 );
    skin = boneAt( iClip.x, b );
  #else
    skin = boneAt( iClip.x, int( aBone.x + .5 ) );
    float w = aBone.z / 255.;
    if ( w > .002 ) skin = skin * ( 1. - w ) + boneAt( iClip.x, int( aBone.y + .5 ) ) * w;
    if ( iClip.z > .002 ) {
      mat4x3 old = boneAt( iClip.y, int( aBone.x + .5 ) );
      if ( w > .002 ) old = old * ( 1. - w ) + boneAt( iClip.y, int( aBone.y + .5 ) ) * w;
      skin = skin * ( 1. - iClip.z ) + old * iClip.z;
    }
  #endif
}
#define TIME ( uTime + aInst * 1.7 )
#define TRAVEL 0.
#define SPIN 7.
#define SWAY 1.
#define LEAN 0.
${MOTION}
${HAT_SEAT}
${PHYSIQUE}mat3 iTurn = turnY( iPlace.w );
if ( iBody.w > 2. ) {
  // Two numbers in one, as Crowd.setTransform packs them: how far over, and which way from their front.
  float over = floor( iBody.w / 4096. ), a = over * ${Math.PI} / 4095., way = ( iBody.w - over * 4096. ) * ${2 * Math.PI} / 4096.;
  iTurn = turnY( iPlace.w + way ) * mat3( 1., 0., 0., 0., cos( a ), sin( a ), 0., -sin( a ), cos( a ) ) * turnY( -way );
}
vec3 stood = skin * vec4( fat, 1. );
mat3 bent = mat3( skin );
#ifndef FAR
if ( aAnim.x > ${Motion.own - 0.5} ) {
  // Animations squash the eyes, brows and mouth around one place on the face, but every head has its own somewhere else.
  mat3 own = mat3( normalize( skin[ 0 ] ), normalize( skin[ 1 ] ), normalize( skin[ 2 ] ) );
  int b = int( aBone.x + .5 );
  vec3 hinge = vec3( 0., b == ${B.eyes} ? ${JOINT(B.eyes)} : b == ${B.brows} ? ${JOINT(B.brows)} : ${JOINT(B.mouth)}, .24 );
  if ( aAnim.x < ${Motion.own + 0.5} ) stood += ( own - bent ) * ( aAnim.yzw - hinge );
  else {
    vec3 q = fat;
    mat3 shut = mat3( 1. );
    if ( aAnim.x > ${Motion.lid - 0.5} ) {
      // Slides down over the eyeball, each point as far as it has to go.
      float a = min( 1., ( 1. - length( skin[ 1 ] ) ) * 1.15 ) * ( aAnim.x - ${Motion.lid}. ) * ${LID_TURN}., s = sin( a ), c = cos( a ) - 1.;
      q -= aAnim.yzw;
      vec2 d = normalize( q.xz + vec2( 0., 1e-5 ) );
      shut = mat3( 1. + c * d.x * d.x, - s * d.x, c * d.x * d.y, s * d.x, 1. + c, s * d.y, c * d.x * d.y, - s * d.y, 1. + c * d.y * d.y );
      q = shut * q + aAnim.yzw;
    }
    stood = own * ( q - hinge ) + skin * vec4( hinge, 1. );
    bent = own * shut;
  }
}
#endif
${GROWN}
vec3 placed = iTurn * stood + iPlace.xyz;
`;

export const BONES_GLSL = /* glsl */ `
attribute vec4 aBone;
uniform highp sampler2D tBones;
${BODY}
mat4x3 boneRow( int row, int b ) {
  ivec2 at = ivec2( b * 3 + ( row / ${BONE_ROWS} ) * ${BONE_CELLS}, row % ${BONE_ROWS} );
  vec4 r0 = texelFetch( tBones, at, 0 );
  vec4 r1 = texelFetch( tBones, at + ivec2( 1, 0 ), 0 );
  vec4 r2 = texelFetch( tBones, at + ivec2( 2, 0 ), 0 );
  return mat4x3( r0.x, r1.x, r2.x, r0.y, r1.y, r2.y, r0.z, r1.z, r2.z, r0.w, r1.w, r2.w );
}
mat4x3 boneAt( float row, int b ) {
  #ifdef FAR
    return boneRow( int( row + .5 ), b );
  #else
    int r = int( floor( row ) );
    float f = row - floor( row );
    mat4x3 m = boneRow( r, b );
    if ( f > .001 ) m = m * ( 1. - f ) + boneRow( r + 1, b ) * f;
    return m;
  #endif
}
/** One of the places in PIVOTS. */
vec3 pivotIn( float row, int k ) {
  int r = int( floor( row ) );
  return mix( texelFetch( tBones, ivec2( k + ( r / ${BONE_ROWS} ) * ${BONE_CELLS}, r % ${BONE_ROWS} ), 0 ).xyz, texelFetch( tBones, ivec2( k + ( ( r + 1 ) / ${BONE_ROWS} ) * ${BONE_CELLS}, ( r + 1 ) % ${BONE_ROWS} ), 0 ).xyz, row - floor( row ) );
}
#define pivotAt( k ) ( iClip.z > .002 ? mix( pivotIn( iClip.x, k ), pivotIn( iClip.y, k ), iClip.z ) : pivotIn( iClip.x, k ) )
`;

export const PAINT = /* glsl */ `
{
  int slot = int( aMat.x + .5 );
  vec3 c = aColor.rgb;
  if ( slot > 0 ) c *= cell( tLook, aInst, ${LOOK_CELLS}, slot - 1 ).rgb;
  vPaint = vec4( c, aColor.a );
  int glow = int( aMat.y + .5 );
  vLit = vec3( 0. );
  if ( glow == ${Glow.window} ) {
    float turnOn = fract( aMat.z / 255. * 7.13 + SEED * 3.7 );
    float on = smoothstep( .25 + turnOn * .5, .3 + turnOn * .5, uNight ) * step( turnOn, .82 );
    vLit = mix( vec3( 1., .56, .18 ), vec3( 1., .72, .38 ), fract( turnOn * 9.7 ) ) * on * 1.15;
    vPaint.rgb *= 1. - on * .8;
  } else if ( glow == ${Glow.lamp} ) {
    vLit = c * smoothstep( .3, .45, uNight ) * 1.9;
  } else if ( glow == ${Glow.always} ) {
    vLit = c * ( .75 + uNight * .5 );
  } else if ( glow == ${Glow.pulse} ) {
    vLit = c * ( .5 + .3 * sin( uTime * 2.6 + position.y * 5. ) + uNight * .25 );
  } else if ( glow == ${Glow.ice} ) {
    vLit = c * c * uNight * ( .95 + .22 * sin( uTime * .7 + position.y * .16 + SEED * 40. ) ) / ( 1. + max( 0., position.y ) * .035 );
  } else if ( glow == ${Glow.flood} ) {
    vLit = c * vec3( 1., .74, .46 ) * smoothstep( .3, .45, uNight ) * ( .1 + .5 * exp( - max( 0., position.y ) * .11 ) );
  }
}
`;

export const FRAG_HEAD = /* glsl */ `
varying vec4 vPaint;
varying vec3 vLit;
varying float vFlash;
uniform float uNight;
`;

/** Splats stay where they are on the body, however it moves, and are different for everybody. Eyes and mouths stay clear. */
export const STAINED = /* glsl */ `
{ int b = int( aBone.x + .5 ); vStain = vec4( position + vec3( fract( aInst * .618 ) * 40., 0., 0. ), iBody.w > 2. || ( b >= 16 && b <= 18 && iBody.w <= 1. ) ? 0. : iBody.w ); }`;

/**
 * Tomato: blots of orange red with a few yellow seeds, more and larger ones the more there is of it. Sets `pulp`, from 0 to 1.
 * With uSplat at 1 they are wet patches with drops on them, and at 2 clumps of snow. Sets `gloss`, for how much all of that shines.
 * Over 1 it is stone instead, which climbs from the feet to the hat with a glowing edge. Sets `petrified`, from 0 to 1.
 */
export const SPLATS = /* glsl */ `
float pulp = 0., petrified = 0., gloss = 0.;
if ( vStain.w > 1.001 ) {
  vec3 at = vStain.xyz;
  float wavy = .05 * sin( at.x * 23. + at.z * 11. ) + .035 * sin( at.z * 37. - at.x * 13. );
  float line = ( vStain.w - 1. ) * 2.35 - .1 + wavy * step( vStain.w, 1.98 );
  petrified = 1. - smoothstep( line - .03, line, at.y );
  float grain = fract( sin( dot( floor( at * 95. ), vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.5453 );
  float cloud = sin( at.x * 9. + sin( at.y * 13. ) * 1.4 ) * sin( at.y * 8. + at.z * 11. );
  float crack = 1. - smoothstep( .0, .05, abs( sin( at.y * 7. + sin( at.x * 13. + at.z * 9. ) * 1.7 ) * sin( at.x * 11. - at.y * 5. + 1.3 ) ) );
  float light = dot( diffuseColor.rgb, vec3( .3, .59, .11 ) );
  vec3 rock = vec3( .36, .365, .35 ) * ( .62 + .62 * sqrt( light ) ) * ( .9 + .16 * grain + .1 * cloud ) * ( 1. - .3 * crack );
  float edge = ( 1. - smoothstep( .0, .09, abs( at.y - line ) ) ) * step( vStain.w, 1.98 );
  diffuseColor.rgb = mix( diffuseColor.rgb, rock, petrified ) + vec3( .35, .9, .12 ) * edge;
} else if ( vStain.w > .01 ) {
  vec3 at = vStain.xyz * vec3( 5.2, 5.2, 5.2 ), cell = floor( at - .5 );
  float seeds = 0., thick = 0.;
  for ( int i = 0; i < 8; i++ ) {
    vec3 c = cell + vec3( i & 1, ( i >> 1 ) & 1, ( i >> 2 ) & 1 );
    vec3 h = fract( sin( vec3( dot( c, vec3( 127.1, 311.7, 74.7 ) ), dot( c, vec3( 269.5, 183.3, 246.1 ) ), dot( c, vec3( 113.5, 271.9, 124.6 ) ) ) ) * 43758.5453 );
    float own = fract( h.x * 7.3 + h.y * 3.1 );
    if ( own > vStain.w * .95 ) continue;
    vec3 off = at - c - .25 - h * .5;
    float round = length( off ) + .09 * sin( atan( off.y, off.x + off.z ) * 5. + h.z * 30. );
    float size = .36 + .42 * vStain.w * ( .6 + .4 * h.z );
    float here = 1. - smoothstep( size - .05, size + .03, round );
    thick = max( thick, here * ( 1. - round / size ) );
    pulp = max( pulp, here );
    seeds = max( seeds, here * ( 1. - smoothstep( .05, .08, length( off - ( h.zxy - .5 ) * .34 ) ) ) );
    seeds = max( seeds, here * ( 1. - smoothstep( .05, .08, length( off - ( h.yzx - .5 ) * .5 ) ) ) );
  }
  if ( uSplat < .5 ) {
    vec3 red = mix( vec3( .8, .075, .024 ), vec3( .62, .03, .014 ), thick );
    diffuseColor.rgb = mix( diffuseColor.rgb, mix( red, vec3( .95, .62, .16 ), seeds * .85 ), pulp );
    gloss = pulp * .8;
  } else if ( uSplat < 1.5 ) {
    // Water spreads in cloth, so all of it gets darker, and most of all where the balloons hit. Drops run off it.
    float soaked = max( vStain.w * .55, smoothstep( 0., .5, thick ) );
    vec3 fine = vStain.xyz * vec3( 17., 11., 17. ), drop = floor( fine );
    vec3 luck = fract( sin( vec3( dot( drop, vec3( 127.1, 311.7, 74.7 ) ), dot( drop, vec3( 269.5, 183.3, 246.1 ) ), dot( drop, vec3( 113.5, 271.9, 124.6 ) ) ) ) * 43758.5453 );
    float drops = step( luck.x, vStain.w * .5 ) * ( 1. - smoothstep( .16, .24, length( fract( fine ) - .3 - luck * .4 ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( .36, .47, .62 ) + vec3( 0., .02, .05 ), soaked );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .7, .92, 1. ), drops * .85 );
    gloss = max( soaked, drops );
  } else {
    float crumbs = fract( sin( dot( floor( vStain.xyz * 60. ), vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.5453 );
    diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( .62, .72, .86 ), vec3( .93, .96, 1. ), smoothstep( .0, .35, thick ) ) * ( .94 + .08 * crumbs ), pulp );
  }
}
`;

/** People who died in an event come apart into small cubes with a glowing edge. How much of them is gone is in the flash, from 2 up to 3. Sets `ember`, for the glow. */
export const DISSOLVE = /* glsl */ `
float ember = 0.;
if ( vFlash > 1.9 ) {
  float gone = vFlash - 2.;
  vec3 fine = floor( vStain.xyz * 30. ), rough = floor( vStain.xyz * 7. );
  float goes = .04 + .5 * fract( sin( dot( fine, vec3( 12.71, 31.17, 7.47 ) ) ) * 4375.85 ) + .46 * fract( sin( dot( rough, vec3( 26.95, 18.33, 24.61 ) ) ) * 4375.85 );
  if ( goes < gone ) discard;
  ember = max( min( .35, gone * 1.2 ), ( 1. - smoothstep( .02, .16, goes - gone ) ) * smoothstep( 0., .1, gone ) );
}
`;
/** The glow of it, over whatever light falls on them. */
export const EMBER = 'outgoingLight = vFlash > 1.9 ? mix( outgoingLight, vec3( .1, .85, 1.1 ), ember ) : mix( outgoingLight, vec3( 1. ), vFlash );';

/** Snow settles on whatever faces up, and rain makes things darker and shinier. Windows and lamps stay clear. */
export const WEATHER = /* glsl */ `
vSnow = -1.;
if ( aMat.y < .5 || abs( aMat.y - ${Glow.flood}. ) < .5 ) {
  float up = objectNormal.y;
  vSnow = uSnow > 0. ? up + .1 * sin( position.x * 5. + position.z * 7. + iMore.z * 9. ) - .75 * ( 1. - uSnow ) : -1.;
  float damp = uWet * ( .35 + .65 * max( 0., up ) );
  vPaint = vec4( vPaint.rgb * ( 1. - damp * .3 ), max( vPaint.a, damp * .4 ) );
}
`;

/** Polished parts reflect a simple made-up sky, and people get a soft edge light so they stand out. */
const FINISH = (kind: Kind) => /* glsl */ `
{
  vec3 V = normalize( vViewPosition );
  float up = dot( reflect( - V, normal ), ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz );
  float day = 1. - uNight * .8;
  vec3 sky = mix( vec3( .32, .3, .27 ), vec3( .95, 1.02, 1.1 ), smoothstep( -.15, .5, up ) );
  outgoingLight += vPaint.a * diffuseColor.rgb * sky * day * .75;
  ${kind === 'people' ? 'outgoingLight += diffuseColor.rgb * pow( 1. - saturate( dot( normal, V ) ), 3. ) * .35 * day;\n  ' + EMBER : ''}
}
#include <opaque_fragment>
`;

/** Decided for each pixel, so that the snow has an edge instead of fading out over a whole face. */
const SNOW_CAP = 'diffuseColor.rgb = mix( vPaint.rgb, vec3( .8, .86, .94 ), smoothstep( .28, .4, vSnow ) );';

/** Lets people fade out who stand in the way. For the two materials that crowds are drawn with. */
export function fades(sh: { vertexShader: string; fragmentShader: string }) {
  sh.vertexShader = `uniform vec4 uClear;\nuniform float uClearTo;\nvarying float vFaded;\n${sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${CLEARING_VERTEX}`)}`;
  sh.fragmentShader = `varying float vFaded;\n${sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${CLEARING_FRAGMENT}`)}`;
}

function patch(m: THREE.Material, kind: Kind, far: boolean, shared: SharedUniforms, depthOnly: boolean) {
  const place = kind === 'world' ? WORLD_PLACE : PEOPLE_PLACE;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    const head = (far ? '#define FAR\n' : '') + (shared.uClear ? FOLK : '') + `#define SEED ${kind === 'world' ? 'iMore.z' : '0.'}\n` + HEAD + (kind === 'people' ? BONES_GLSL : 'uniform float uSnow, uWet, uWind;\nvarying float vSnow;\n');
    sh.vertexShader = head + sh.vertexShader;
    if (depthOnly) {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `${place}\nvec3 transformed = placed;`);
      return;
    }
    if (shared.uClear) fades(sh);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `${place}\nvec3 objectNormal = ${kind === 'world' ? 'iTurn * ( mTurn * normal )' : 'iTurn * ( bent * ( swell * ( mTurn * normal ) ) )'};
        vFlash = ${kind === 'people' ? 'iBody.y' : '0.'};${kind === 'people' ? STAINED : ''}\n${PAINT}${kind === 'world' ? WEATHER : ''}`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = placed;');
    sh.fragmentShader =
      FRAG_HEAD + (kind === 'world' ? 'varying float vSnow;\n' : 'varying vec4 vStain;\nuniform float uSplat;\n') +
      sh.fragmentShader
        .replace('#include <color_fragment>', kind === 'world' ? SNOW_CAP : `diffuseColor.rgb = vPaint.rgb;\n${SPLATS}${DISSOLVE}`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix( roughness, .28, ${kind === 'people' ? 'max( vPaint.a, gloss )' : 'vPaint.a'} );`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = emissive * vPaint.rgb + vLit;')
        .replace('#include <opaque_fragment>', FINISH(kind));
  };
  m.customProgramCacheKey = () => `tpl-${kind}-${far}-${depthOnly}-${!!shared.uClear}`;
  return m;
}

export interface MaterialSet { main: THREE.Material; depth: THREE.Material }

/** The one material (and its shadow twin) that everything of a kind shares. */
export function makeMaterials(kind: Kind, shared: SharedUniforms, far = false): MaterialSet {
  return {
    main: patch(new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0 }), kind, far, shared, false),
    depth: patch(new THREE.MeshDepthMaterial(), kind, far, shared, true),
  };
}

export { Slot };
