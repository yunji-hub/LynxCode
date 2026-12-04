import styles from './styles.module.scss';
import { useStore } from '@nanostores/react';
import { themeStore } from '~/lib/stores/theme';
import { classNames } from '~/utils/classNames';

const BackgroundRays = () => {

  const theme = useStore(themeStore);

  return (
    // <div className={`${styles.rayContainer} `}>
    //   <div className={`${styles.lightRay} ${styles.ray1}`}></div>
    //   <div className={`${styles.lightRay} ${styles.ray2}`}></div>
    //   <div className={`${styles.lightRay} ${styles.ray3}`}></div>
    //   <div className={`${styles.lightRay} ${styles.ray4}`}></div>
    //   <div className={`${styles.lightRay} ${styles.ray5}`}></div>
    //   <div className={`${styles.lightRay} ${styles.ray6}`}></div>
    //   <div className={`${styles.lightRay} ${styles.ray7}`}></div>
    //   <div className={`${styles.lightRay} ${styles.ray8}`}></div>
    // </div>
    <div className={classNames(`${styles.rayBackground}`, { [styles.rayBackgroundDark] : theme === 'dark' })}></div>
  );
};

export default BackgroundRays;
