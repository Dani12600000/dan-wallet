import Svg, { Circle } from 'react-native-svg';
import { useCores } from '../tema';

/** Um punhado de moedas. Só enfeita. */
export function MoedasJuntas() {
  const { fundo } = useCores();
  return (
    <Svg width={118} height={42} viewBox="0 0 118 42">
      <Circle cx={21} cy={21} r={20} fill="#C3C9CC" />
      <Circle cx={21} cy={21} r={13} fill="#E2B84B" />
      <Circle cx={50} cy={22.5} r={18.5} fill="#E2B84B" stroke={fundo} strokeWidth={2} />
      <Circle cx={50} cy={22.5} r={11.5} fill="#D5DADC" />
      <Circle cx={76} cy={22} r={19} fill="#E2B84B" stroke={fundo} strokeWidth={2} />
      <Circle cx={100} cy={24} r={16.5} fill="#C27B48" stroke={fundo} strokeWidth={2} />
    </Svg>
  );
}
