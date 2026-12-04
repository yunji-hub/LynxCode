export const toastConfig = () => {
  return {
    autoClose: 2500,
    hideProgressBar: true,
    pauseOnHover: false,
    draggable: false,
    closeOnClick: false,
    closeButton: false,
    progress: undefined,
  };
};

export const toastConfigNone = toastConfig();
