import type { PetAnimation, PetIdleCue } from "./deskPetTypes";

export interface DeskPetSpriteProps {
  animation: PetAnimation;
  idleCue: PetIdleCue;
}

export function DeskPetSprite({ animation, idleCue }: DeskPetSpriteProps) {
  return (
    <div
      className="desk-pet__sprite"
      data-animation={animation}
      data-idle-cue={idleCue}
    >
      <div className="desk-pet__ear desk-pet__ear--left" />
      <div className="desk-pet__ear desk-pet__ear--right" />
      <div className="desk-pet__body" />
      <div className="desk-pet__face">
        <div className="desk-pet__eye desk-pet__eye--left" />
        <div className="desk-pet__eye desk-pet__eye--right" />
        <div className="desk-pet__cheek desk-pet__cheek--left" />
        <div className="desk-pet__cheek desk-pet__cheek--right" />
        <div className="desk-pet__mouth" />
      </div>
      <div className="desk-pet__sparkle">✦</div>
      <div className="desk-pet__sleep-mark">zZ</div>
    </div>
  );
}
